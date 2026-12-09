/**
 * How each dashboard "table" maps onto a tab of the Operations Database
 * Google Sheet. The Sheet is the source of truth and keeps its own column
 * names and labels; this file translates both ways.
 *
 * Columns are found by header name, never by position, so reordering or
 * adding columns in the Sheet doesn't break anything. Dashboard fields that a
 * tab has no column for are simply not stored.
 */

import type { Cell } from "./google";
import {
  isoDateToSerial,
  joinName,
  readDate,
  readDateTime,
  readNum,
  readText,
  snake,
  splitName,
  title,
  toSheetId,
} from "./convert";

export type Rec = Record<string, unknown>;
export type RowObj = Record<string, Cell>;

/**
 * Column kinds:
 *  text      plain text
 *  num       number / currency
 *  date      a DATE column (stored as a date serial)
 *  datetext  a TEXT column holding YYYY-MM-DD
 *  datetime  a TEXT column holding an ISO timestamp
 */
type Kind = "text" | "num" | "date" | "datetext" | "datetime";

interface LabelEnum {
  /** dashboard value → Sheet label, where title-casing isn't right */
  write?: Record<string, string>;
  /** Sheet label → dashboard value, where snake-casing isn't right */
  read?: Record<string, string>;
  /** dashboard value when the cell is empty or unknown */
  fallback?: string;
  /** dashboard values the cell may hold; anything else becomes fallback */
  allowed?: readonly string[];
}

export interface FieldSpec {
  col: string;
  kind?: Kind;
  /** id prefix when this field holds (or points to) a record id */
  ref?: string;
  label?: LabelEnum;
}

export interface TableDef {
  tab: string;
  /** dashboard field → column. Must include `id`. */
  fields: Record<string, FieldSpec>;
  /** Fill computed dashboard fields from the row. */
  read?: (rec: Rec, row: RowObj) => void;
  /** Add computed columns for a write. */
  write?: (patch: Rec, out: RowObj, isInsert: boolean) => void;
  /** Rows to leave out of the dashboard (e.g. voided). */
  include?: (row: RowObj) => boolean;
  /** Child rows to delete along with a record: other table + its pointer field. */
  cascade?: { table: string; field: string }[];
  /**
   * Money records are never erased from the Sheet: a delete in the dashboard
   * sets this column to this value instead (and `include` hides the row).
   */
  softDelete?: { col: string; value: string };
}

const nowIso = () => new Date().toISOString();
const todayIso = () => nowIso().slice(0, 10);

function readLabel(v: Cell | undefined, e: LabelEnum): string | undefined {
  const s = readText(v);
  if (!s) return e.fallback;
  const mapped = e.read?.[s] ?? snake(s);
  if (e.allowed && !e.allowed.includes(mapped)) return e.fallback;
  return mapped;
}
function writeLabel(v: unknown, e: LabelEnum): Cell {
  if (v === null || v === undefined || v === "") return "";
  const s = String(v);
  return e.write?.[s] ?? title(s);
}

export function readField(spec: FieldSpec, v: Cell | undefined): unknown {
  if (spec.label) return readLabel(v, spec.label);
  switch (spec.kind) {
    case "num":
      return readNum(v);
    case "date":
    case "datetext":
      return readDate(v);
    case "datetime":
      return readDateTime(v);
    default:
      return readText(v);
  }
}

export function writeField(spec: FieldSpec, v: unknown): Cell {
  if (v === null || v === undefined) return "";
  if (spec.ref) return toSheetId(spec.ref, v);
  if (spec.label) return writeLabel(v, spec.label);
  switch (spec.kind) {
    case "num": {
      if (v === "") return "";
      const n = Number(v);
      return isNaN(n) ? "" : n;
    }
    case "date":
      return v === "" ? "" : isoDateToSerial(String(v));
    case "datetext":
      return String(v).slice(0, 10);
    default:
      return typeof v === "number" || typeof v === "boolean" ? v : String(v);
  }
}

/** A Sheet row (as header → cell) → a dashboard record. */
export function rowToRecord(def: TableDef, row: RowObj): Rec {
  const rec: Rec = {};
  for (const [field, spec] of Object.entries(def.fields)) {
    const v = readField(spec, row[spec.col]);
    if (v !== undefined) rec[field] = v;
  }
  def.read?.(rec, row);
  return rec;
}

/** A dashboard record or patch → the columns to write. */
export function recordToColumns(def: TableDef, patch: Rec, isInsert: boolean): RowObj {
  const out: RowObj = {};
  for (const [field, v] of Object.entries(patch)) {
    const spec = def.fields[field];
    if (!spec) continue;
    if (field === "id" && !isInsert) continue;
    out[spec.col] = writeField(spec, v);
  }
  def.write?.(patch, out, isInsert);
  return out;
}

/** A filter value from the dashboard → what the record will hold after reading. */
export function filterValue(def: TableDef, field: string, value: unknown): string {
  const spec = def.fields[field];
  if (spec?.ref) return toSheetId(spec.ref, value);
  return value === null || value === undefined ? "" : String(value);
}

// ---------------------------------------------------------------------------
// Shared label sets
// ---------------------------------------------------------------------------

const PIPELINE: LabelEnum = {
  write: {
    new_lead: "New Inquiry",
    contacted: "Contacted",
    consultation: "Consultation Scheduled",
    interested: "Interested",
    enrollment_pending: "Tutor Matching",
    converted: "Enrolled",
    lost: "Closed",
  },
  read: {
    "New Inquiry": "new_lead",
    Contacted: "contacted",
    "Consultation Scheduled": "consultation",
    Interested: "interested",
    "Tutor Matching": "enrollment_pending",
    Enrolled: "converted",
    Closed: "lost",
  },
  fallback: "new_lead",
};

const LEAD_SOURCES = [
  "referral",
  "google",
  "instagram",
  "facebook",
  "website",
  "school",
  "community_event",
  "word_of_mouth",
  "other",
] as const;

const ONE_TIME: LabelEnum = { write: { one_time: "One-time" } };

const PAYMENT_METHODS = ["Zelle", "Bank Transfer", "Card", "Cash", "Check", "Other"];
/** Free-text method → the Sheet's dropdown label when it matches one. */
function method(v: unknown): Cell {
  if (v === null || v === undefined || v === "") return "";
  const s = String(v).trim();
  const hit = PAYMENT_METHODS.find((m) => snake(m) === snake(s));
  return hit ?? s;
}

const isoAt = (v: Cell | undefined) => readDateTime(v) ?? "";

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

export const TABLES: Record<string, TableDef> = {
  // ----- CRM -------------------------------------------------------------
  leads: {
    tab: "Registrations",
    fields: {
      id: { col: "RegistrationID", ref: "REG" },
      pipeline_stage: { col: "Status", label: PIPELINE },
      grade: { col: "Grade" },
      subject_needed: { col: "Subjects" },
      email: { col: "ParentEmail" },
      phone: { col: "ParentPhone" },
      location: { col: "Zip" },
      estimated_value: { col: "EstimatedValue", kind: "num" },
      last_contact_date: { col: "LastContactDate", kind: "date" },
      next_follow_up_date: { col: "NextFollowUpDate", kind: "date" },
      notes: { col: "Notes" },
      converted_client_id: { col: "ConvertedParentID", ref: "PAR" },
      created_at: { col: "SubmittedAt", kind: "datetime" },
    },
    read(rec, row) {
      const parent = joinName(row.ParentFirstName, row.ParentLastName);
      const student = joinName(row.StudentFirstName, row.StudentLastName);
      rec.guardian_name = parent || student || "(no name)";
      if (student) rec.student_name = student;
      if (!rec.email && row.StudentEmail) rec.email = String(row.StudentEmail);
      if (!rec.phone && row.StudentPhone) rec.phone = String(row.StudentPhone);
      const src = snake(String(row.Source ?? ""));
      rec.lead_source = (LEAD_SOURCES as readonly string[]).includes(src)
        ? src
        : /web|form/.test(src)
          ? "website"
          : src
            ? "other"
            : undefined;
      rec.created_at = rec.created_at ?? "";
      rec.date_received = readDate(row.SubmittedAt) ?? "";
      rec.updated_at = rec.created_at;
    },
    write(patch, out, isInsert) {
      if ("guardian_name" in patch) {
        const n = splitName(patch.guardian_name as string);
        out.ParentFirstName = n.first;
        out.ParentLastName = n.last;
      }
      if ("student_name" in patch) {
        const n = splitName(patch.student_name as string);
        out.StudentFirstName = n.first;
        out.StudentLastName = n.last;
      }
      if ("lead_source" in patch) out.Source = patch.lead_source ? title(String(patch.lead_source)) : "";
      if (isInsert && !out.SubmittedAt) out.SubmittedAt = nowIso();
    },
  },

  lead_activities: {
    tab: "Lead Activities",
    fields: {
      id: { col: "ActivityID", ref: "ACT" },
      lead_id: { col: "RegistrationID", ref: "REG" },
      activity_type: { col: "ActivityType", label: { fallback: "note" } },
      contact_method: { col: "ContactMethod" },
      occurred_at: { col: "OccurredAt", kind: "datetime" },
      notes: { col: "Notes" },
    },
    write(_patch, out, isInsert) {
      if (isInsert) out.CreatedAt = nowIso();
    },
  },

  clients: {
    tab: "Parents",
    fields: {
      id: { col: "ParentID", ref: "PAR" },
      email: { col: "Email" },
      phone: { col: "Phone" },
      status: { col: "Status", label: { fallback: "active" } },
      acquisition_source: { col: "AcquisitionSource" },
      customer_since: { col: "DateAdded", kind: "datetext" },
      billing_notes: { col: "BillingNotes" },
      notes: { col: "Notes" },
    },
    read(rec, row) {
      const full = joinName(row.FirstName, row.LastName);
      rec.primary_contact_name = full || undefined;
      rec.family_name = readText(row.LastName) ?? (full || "(no name)");
      rec.created_at = isoAt(row.DateAdded);
      rec.updated_at = isoAt(row.UpdatedAt) || rec.created_at;
    },
    write(patch, out, isInsert) {
      if ("primary_contact_name" in patch && patch.primary_contact_name) {
        const n = splitName(patch.primary_contact_name as string);
        out.FirstName = n.first;
        out.LastName = n.last || String(patch.family_name ?? "");
      } else if ("family_name" in patch) {
        out.LastName = String(patch.family_name ?? "");
      }
      if (isInsert && !out.DateAdded) out.DateAdded = todayIso();
      out.UpdatedAt = nowIso();
    },
  },

  // ----- Workforce -------------------------------------------------------
  workers: {
    tab: "Tutors",
    fields: {
      id: { col: "TutorID", ref: "TUT" },
      first_name: { col: "FirstName" },
      last_name: { col: "LastName" },
      email: { col: "Email" },
      phone: { col: "Phone" },
      status: {
        col: "Status",
        label: { write: { on_leave: "Inactive" }, fallback: "active" },
      },
      start_date: { col: "StartDate", kind: "datetext" },
      compensation_rate: { col: "HourlyPayRate", kind: "num" },
      documentation_status: { col: "BackgroundCheckStatus" },
      notes: { col: "Notes" },
    },
    read(rec, row) {
      rec.worker_type = "tutor";
      rec.role_title = "Tutor";
      rec.compensation_type = "hourly";
      rec.created_at = isoAt(row.StartDate) || isoAt(row.UpdatedAt);
      rec.updated_at = isoAt(row.UpdatedAt) || rec.created_at;
    },
    write(_patch, out) {
      out.UpdatedAt = nowIso();
    },
  },

  /** Each payroll row is one compensation record. */
  compensation_records: {
    tab: "Tutor Payroll",
    fields: {
      id: { col: "PayrollID", ref: "PRL" },
      worker_id: { col: "TutorID", ref: "TUT" },
      period_start: { col: "PayPeriodStart", kind: "date" },
      period_end: { col: "PayPeriodEnd", kind: "date" },
      rate: { col: "HourlyRate", kind: "num" },
      amount_earned: { col: "AmountOwed", kind: "num" },
      notes: { col: "Notes" },
    },
    include: (row) => row.Status !== "Void",
    softDelete: { col: "Status", value: "Void" },
    read(rec, row) {
      const mins = readNum(row.PayableMinutes);
      if (mins !== undefined) rec.units = Math.round((mins / 60) * 100) / 100;
      rec.created_at = isoAt(row.PayPeriodStart);
    },
    write(patch, out, isInsert) {
      if ("units" in patch && patch.units !== undefined && patch.units !== null) {
        out.PayableMinutes = Math.round(Number(patch.units) * 60);
      }
      if (isInsert) out.Status = "Approved";
    },
  },

  // ----- Finance ---------------------------------------------------------
  invoices: {
    tab: "Invoices",
    fields: {
      id: { col: "InvoiceID", ref: "INV" },
      client_id: { col: "ParentID", ref: "PAR" },
      issue_date: { col: "IssueDate", kind: "date" },
      due_date: { col: "DueDate", kind: "date" },
      subtotal: { col: "Subtotal", kind: "num" },
      total: { col: "TotalAmount", kind: "num" },
      amount_paid: { col: "AmountPaid", kind: "num" },
      balance: { col: "BalanceDue", kind: "num" },
      status: {
        col: "Status",
        label: {
          write: { cancelled: "Void" },
          read: { Approved: "draft", Overdue: "sent", Void: "cancelled" },
          fallback: "draft",
        },
      },
      notes: { col: "Notes" },
    },
    read(rec, row) {
      rec.invoice_number = rec.id;
      rec.adjustments = (readNum(row.TaxAmount) ?? 0) - (readNum(row.DiscountAmount) ?? 0);
      rec.subtotal = rec.subtotal ?? 0;
      rec.total = rec.total ?? 0;
      rec.amount_paid = rec.amount_paid ?? 0;
      rec.balance = rec.balance ?? 0;
      rec.created_at = isoAt(row.IssueDate);
      rec.updated_at = isoAt(row.SentAt) || rec.created_at;
    },
    write(patch, out, isInsert) {
      if ("adjustments" in patch) {
        const adj = Number(patch.adjustments ?? 0) || 0;
        out.DiscountAmount = adj === 0 ? 0 : -adj;
      }
      if (patch.status === "sent") out.SentAt = nowIso();
      if (isInsert) out.Currency = "USD";
    },
    include: (row) => row.Status !== "Void",
    softDelete: { col: "Status", value: "Void" },
  },

  invoice_items: {
    tab: "Invoice Items",
    fields: {
      id: { col: "InvoiceItemID", ref: "ITM" },
      invoice_id: { col: "InvoiceID", ref: "INV" },
      description: { col: "Description" },
      quantity: { col: "Quantity", kind: "num" },
      rate: { col: "UnitRate", kind: "num" },
      amount: { col: "Amount", kind: "num" },
    },
    write(_patch, out, isInsert) {
      if (isInsert) out.ItemType = "Other";
    },
  },

  /** Invoice payments only; payments with no invoice show up as revenue. */
  payments: {
    tab: "Payments",
    fields: {
      id: { col: "PaymentID", ref: "PAY" },
      invoice_id: { col: "InvoiceID", ref: "INV" },
      client_id: { col: "ParentID", ref: "PAR" },
      amount: { col: "Amount", kind: "num" },
      payment_date: { col: "PaymentDate", kind: "date" },
      payment_method: { col: "PaymentMethod" },
      reference_number: { col: "TransactionReference" },
      notes: { col: "Notes" },
      verified_by: { col: "VerifiedBy" },
    },
    include: (row) => !!row.InvoiceID && row.Status !== "Refunded" && row.Status !== "Reversed",
    softDelete: { col: "Status", value: "Reversed" },
    read(rec) {
      rec.created_at = rec.payment_date ? `${rec.payment_date}T00:00:00.000Z` : "";
    },
    write(patch, out, isInsert) {
      if ("payment_method" in patch) out.PaymentMethod = method(patch.payment_method);
      if (isInsert) {
        out.Currency = "USD";
        out.Status = "Received";
        // Typed in on the dashboard: nothing from the bank backs it yet.
        if (!out.VerifiedBy) out.VerifiedBy = "Manual Entry";
      }
    },
  },

  expenses: {
    tab: "Expenses",
    fields: {
      id: { col: "ExpenseID", ref: "EXP" },
      payee: { col: "Vendor" },
      date: { col: "ExpenseDate", kind: "date" },
      due_date: { col: "DueDate", kind: "date" },
      category: {
        col: "Category",
        label: {
          write: {
            office_supplies: "Office",
            tutor_compensation: "Contractor Compensation",
          },
          read: { Office: "office_supplies" },
          fallback: "other",
        },
      },
      description: { col: "Description" },
      amount: { col: "Amount", kind: "num" },
      payment_method: { col: "PaymentMethod" },
      recurring_status: { col: "RecurringStatus", label: { ...ONE_TIME, fallback: "one_time" } },
      payment_status: {
        col: "Status",
        label: { read: { Reconciled: "paid" }, fallback: "pending" },
      },
      notes: { col: "Notes" },
    },
    include: (row) => row.Status !== "Void",
    softDelete: { col: "Status", value: "Void" },
    read(rec) {
      rec.payee = rec.payee ?? "";
      rec.amount = rec.amount ?? 0;
      rec.date = rec.date ?? "";
      // The Sheet has no separate paid-on column: a paid expense was paid on its ExpenseDate.
      rec.payment_date = rec.payment_status === "paid" && rec.date ? rec.date : null;
      rec.created_at = rec.date ? `${rec.date}T00:00:00.000Z` : "";
      rec.updated_at = rec.created_at;
    },
    write(patch, out, isInsert) {
      if ("payment_method" in patch) out.PaymentMethod = method(patch.payment_method);
      if (isInsert) out.Currency = "USD";
    },
  },

  // ----- Operations ------------------------------------------------------
  projects: {
    tab: "Projects",
    fields: {
      id: { col: "ProjectID", ref: "PRJ" },
      name: { col: "Name" },
      description: { col: "Description" },
      owner: { col: "Owner" },
      start_date: { col: "StartDate", kind: "date" },
      due_date: { col: "DueDate", kind: "date" },
      priority: { col: "Priority", label: {} },
      status: { col: "Status", label: { fallback: "planned" } },
      progress_percent: { col: "ProgressPercent", kind: "num" },
      budget: { col: "Budget", kind: "num" },
      notes: { col: "Notes" },
      created_at: { col: "CreatedAt", kind: "datetime" },
      updated_at: { col: "UpdatedAt", kind: "datetime" },
    },
    write(_patch, out) {
      out.UpdatedAt = nowIso();
    },
  },

  tasks: {
    tab: "Tasks",
    fields: {
      id: { col: "TaskID", ref: "TSK" },
      title: { col: "Title" },
      description: { col: "Description" },
      project_id: { col: "ProjectID", ref: "PRJ" },
      assignee: { col: "Assignee" },
      priority: { col: "Priority", label: {} },
      due_date: { col: "DueDate", kind: "date" },
      status: { col: "Status", label: { fallback: "to_do" } },
      created_at: { col: "CreatedAt", kind: "datetime" },
      completed_at: { col: "CompletedAt", kind: "datetime" },
    },
  },

  business_events: {
    tab: "Calendar Events",
    fields: {
      id: { col: "EventID", ref: "EVT" },
      title: { col: "Title" },
      event_type: { col: "EventType", label: {} },
      event_date: { col: "EventDate", kind: "date" },
      notes: { col: "Notes" },
      created_at: { col: "CreatedAt", kind: "datetime" },
    },
  },

  vendors: {
    tab: "Vendors",
    fields: {
      id: { col: "VendorID", ref: "VEN" },
      name: { col: "Name" },
      category: { col: "Category" },
      contact_name: { col: "ContactName" },
      email: { col: "Email" },
      website: { col: "Website" },
      service_provided: { col: "ServiceProvided" },
      cost: { col: "Cost", kind: "num" },
      billing_frequency: { col: "BillingFrequency", label: ONE_TIME },
      start_date: { col: "StartDate", kind: "date" },
      renewal_date: { col: "RenewalDate", kind: "date" },
      status: { col: "Status", label: { fallback: "active" } },
      notes: { col: "Notes" },
      created_at: { col: "CreatedAt", kind: "datetime" },
    },
  },

  subscriptions: {
    tab: "Subscriptions",
    fields: {
      id: { col: "SubscriptionID", ref: "SUB" },
      service_name: { col: "ServiceName" },
      vendor_id: { col: "VendorID", ref: "VEN" },
      category: { col: "Category" },
      monthly_cost: { col: "MonthlyCost", kind: "num" },
      annual_cost: { col: "AnnualCost", kind: "num" },
      billing_frequency: { col: "BillingFrequency", label: {} },
      renewal_date: { col: "RenewalDate", kind: "date" },
      payment_method: { col: "PaymentMethod" },
      owner: { col: "Owner" },
      status: { col: "Status", label: { fallback: "active" } },
      created_at: { col: "CreatedAt", kind: "datetime" },
    },
  },

  documents: {
    tab: "Documents",
    fields: {
      id: { col: "DocumentID", ref: "DOC" },
      title: { col: "Title" },
      category: { col: "Category", label: { write: { hr: "HR" } } },
      external_url: { col: "URL" },
      notes: { col: "Notes" },
      created_at: { col: "CreatedAt", kind: "datetime" },
    },
  },

  sops: {
    tab: "SOPs",
    fields: {
      id: { col: "SOPID", ref: "SOP" },
      title: { col: "Title" },
      category: { col: "Category" },
      description: { col: "Description" },
      content: { col: "Content" },
      owner: { col: "Owner" },
      version: { col: "Version", kind: "num" },
      status: { col: "Status", label: { fallback: "draft" } },
      updated_at: { col: "UpdatedAt", kind: "datetime" },
    },
    read(rec) {
      rec.content = rec.content ?? "";
      rec.version = rec.version ?? 1;
    },
  },

  // ----- Tutoring (new dashboard pages) ----------------------------------
  students: {
    tab: "Students",
    fields: {
      id: { col: "StudentID", ref: "STU" },
      registration_id: { col: "RegistrationID", ref: "REG" },
      first_name: { col: "FirstName" },
      last_name: { col: "LastName" },
      email: { col: "Email" },
      phone: { col: "Phone" },
      grade: { col: "Grade" },
      subjects: { col: "Subjects" },
      parent_id: { col: "ParentID", ref: "PAR" },
      tutor_id: { col: "TutorID", ref: "TUT" },
      enrollment_date: { col: "EnrollmentDate", kind: "datetext" },
      status: { col: "Status", label: { fallback: "active" } },
      preferred_format: { col: "PreferredFormat" },
      sessions_per_week: { col: "SessionsPerWeek", kind: "num" },
      notes: { col: "Notes" },
      created_at: { col: "DateAdded", kind: "datetime" },
      updated_at: { col: "UpdatedAt", kind: "datetime" },
    },
    write(_patch, out, isInsert) {
      if (isInsert && !out.DateAdded) out.DateAdded = todayIso();
      out.UpdatedAt = nowIso();
    },
  },

  assignments: {
    tab: "Assignments",
    fields: {
      id: { col: "AssignmentID", ref: "ASG" },
      parent_id: { col: "ParentID", ref: "PAR" },
      tutor_id: { col: "TutorID", ref: "TUT" },
      primary_student_id: { col: "PrimaryStudentID", ref: "STU" },
      name: { col: "AssignmentName" },
      service_type: { col: "ServiceType" },
      format: { col: "Format" },
      billing_type: { col: "BillingType" },
      client_hourly_rate: { col: "ClientHourlyRate", kind: "num" },
      tutor_hourly_rate: { col: "TutorHourlyRate", kind: "num" },
      start_date: { col: "StartDate", kind: "date" },
      end_date: { col: "EndDate", kind: "date" },
      status: { col: "Status", label: { fallback: "pending" } },
      sessions_per_week: { col: "SessionsPerWeek", kind: "num" },
      schedule: { col: "Schedule" },
      cancellation_policy: { col: "CancellationPolicy" },
      notes: { col: "Notes" },
    },
  },

  sessions: {
    tab: "Sessions",
    fields: {
      id: { col: "SessionID", ref: "SES" },
      assignment_id: { col: "AssignmentID", ref: "ASG" },
      tutor_id: { col: "TutorID", ref: "TUT" },
      parent_id: { col: "ParentID", ref: "PAR" },
      session_date: { col: "SessionDate", kind: "date" },
      start_time: { col: "StartTime" },
      end_time: { col: "EndTime" },
      actual_minutes: { col: "ActualMinutes", kind: "num" },
      attendance_status: { col: "AttendanceStatus", label: {} },
      billable_minutes: { col: "BillableMinutes", kind: "num" },
      payable_minutes: { col: "PayableMinutes", kind: "num" },
      client_hourly_rate: { col: "ClientHourlyRate", kind: "num" },
      tutor_hourly_rate: { col: "TutorHourlyRate", kind: "num" },
      client_charge: { col: "ClientCharge", kind: "num" },
      tutor_compensation: { col: "TutorCompensation", kind: "num" },
      billing_status: { col: "BillingStatus", label: {} },
      review_status: { col: "ReviewStatus", label: {} },
      session_notes: { col: "SessionNotes" },
      notes: { col: "Notes" },
      submitted_at: { col: "SubmittedAt", kind: "datetime" },
    },
    read(rec, row) {
      // Times are stored as a fraction of a day.
      for (const [field, col] of [
        ["start_time", "StartTime"],
        ["end_time", "EndTime"],
      ] as const) {
        const v = row[col];
        if (typeof v === "number") {
          const mins = Math.round((v % 1) * 1440);
          rec[field] = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
        }
      }
    },
  },

  // ----- Office: inbox, automation health, Sheet settings ----------------
  applications: {
    tab: "Applications",
    fields: {
      id: { col: "ApplicationID", ref: "APP" },
      submitted_at: { col: "SubmittedAt", kind: "datetime" },
      status: { col: "Status", label: { fallback: "new_application" } },
      first_name: { col: "FirstName" },
      last_name: { col: "LastName" },
      email: { col: "Email" },
      phone: { col: "Phone" },
      zip: { col: "Zip" },
      education: { col: "Education" },
      grades: { col: "Grades" },
      subjects: { col: "Subjects" },
      experience: { col: "Experience" },
      format: { col: "Format" },
      days: { col: "Days" },
      story: { col: "Story" },
      qualifications: { col: "Qualifications" },
      notes: { col: "Notes" },
      source: { col: "Source" },
      converted_tutor_id: { col: "ConvertedTutorID", ref: "TUT" },
      reviewed_at: { col: "ReviewedAt", kind: "datetime" },
      interview_invite_sent_at: { col: "InterviewInviteSentAt", kind: "datetime" },
    },
  },

  contacts: {
    tab: "Contacts",
    fields: {
      id: { col: "ContactID", ref: "CON" },
      submitted_at: { col: "SubmittedAt", kind: "datetime" },
      status: {
        col: "Status",
        label: { write: { follow_up_needed: "Follow-up Needed" }, fallback: "new_message" },
      },
      first_name: { col: "FirstName" },
      last_name: { col: "LastName" },
      email: { col: "Email" },
      phone: { col: "Phone" },
      message: { col: "Message" },
      category: { col: "Category" },
      replied_at: { col: "RepliedAt", kind: "datetime" },
      notes: { col: "Notes" },
      source: { col: "Source" },
    },
  },

  exceptions: {
    tab: "Exceptions",
    fields: {
      id: { col: "ExceptionID", ref: "EXC" },
      created_at: { col: "CreatedAt", kind: "datetime" },
      source: { col: "Source" },
      source_record_id: { col: "SourceRecordID" },
      related_table: { col: "RelatedTable" },
      related_record_id: { col: "RelatedRecordID" },
      exception_type: { col: "ExceptionType" },
      severity: { col: "Severity", label: { fallback: "medium" } },
      description: { col: "Description" },
      status: { col: "Status", label: { fallback: "open" } },
      assigned_to: { col: "AssignedTo" },
      resolved_at: { col: "ResolvedAt", kind: "datetime" },
      resolution: { col: "Resolution" },
      notes: { col: "Notes" },
    },
  },

  automation_log: {
    tab: "Automation Log",
    fields: {
      id: { col: "LogID" },
      workflow_name: { col: "WorkflowName" },
      execution_id: { col: "ExecutionID" },
      event_at: { col: "EventAt", kind: "datetime" },
      source: { col: "Source" },
      source_record_id: { col: "SourceRecordID" },
      target_table: { col: "TargetTable" },
      target_record_id: { col: "TargetRecordID" },
      action: { col: "Action" },
      status: { col: "Status", label: { fallback: "success" } },
      error_message: { col: "ErrorMessage" },
      notes: { col: "Notes" },
    },
  },

  sheet_settings: {
    tab: "Settings",
    fields: {
      id: { col: "SettingKey" },
      value: { col: "SettingValue" },
      data_type: { col: "DataType" },
      category: { col: "Category" },
      effective_from: { col: "EffectiveFrom", kind: "date" },
      effective_to: { col: "EffectiveTo", kind: "date" },
      status: { col: "Status", label: { fallback: "active" } },
      description: { col: "Description" },
      updated_at: { col: "UpdatedAt", kind: "datetime" },
    },
  },
};

/** Tables the dashboard only reads: the API refuses writes to them. */
export const READ_ONLY_TABLES: ReadonlySet<string> = new Set(["automation_log", "sheet_settings"]);

/**
 * Tables the dashboard reads and writes that have no tab of their own; the
 * route handler builds them from other tabs (see VIRTUAL handling there).
 */
export const VIRTUAL_TABLES = [
  "revenue",
  "tutor_details",
  "worker_payments",
  "worker_payment_items",
] as const;
export type VirtualTable = (typeof VIRTUAL_TABLES)[number];

export function isKnownTable(name: string): boolean {
  return name in TABLES || (VIRTUAL_TABLES as readonly string[]).includes(name);
}
