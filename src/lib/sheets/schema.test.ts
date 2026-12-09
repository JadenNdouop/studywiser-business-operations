import { describe, expect, it } from "vitest";

import { isoDateToSerial, serialToIsoDate, splitName, toSheetId } from "./convert";
import { TABLES, filterValue, recordToColumns, rowToRecord } from "./schema";

const UUID = "3f2a9c1e-7b4d-4e2a-9c1e-7b4d4e2a9c1e";

describe("ids", () => {
  it("turns a dashboard uuid into a prefixed Sheet id, the same way every time", () => {
    expect(toSheetId("PAR", UUID)).toBe("PAR-3F2A9C1E7B");
    expect(toSheetId("PAR", UUID)).toBe(toSheetId("PAR", UUID));
  });
  it("leaves existing Sheet ids alone", () => {
    expect(toSheetId("PAR", "PAR-0004")).toBe("PAR-0004");
    expect(toSheetId("REG", "REG-18f3abc")).toBe("REG-18f3abc");
  });
  it("matches filters on uuids against the stored Sheet id", () => {
    expect(filterValue(TABLES.payments, "invoice_id", UUID)).toBe("INV-3F2A9C1E7B");
  });
});

describe("dates", () => {
  it("round-trips a date through the Sheet serial", () => {
    expect(isoDateToSerial("2026-12-08")).toBe(46364);
    expect(serialToIsoDate(46364)).toBe("2026-12-08");
  });
});

describe("names", () => {
  it("splits on the last space", () => {
    expect(splitName("Jamie Lee Testcase")).toEqual({ first: "Jamie Lee", last: "Testcase" });
    expect(splitName("Prince")).toEqual({ first: "Prince", last: "" });
  });
});

describe("leads ↔ Registrations", () => {
  const row = {
    RegistrationID: "REG-abc",
    SubmittedAt: "2026-12-01T15:00:00.000Z",
    Status: "Tutor Matching",
    StudentFirstName: "Sam",
    StudentLastName: "Example",
    ParentFirstName: "Pat",
    ParentLastName: "Example",
    ParentEmail: "pat@example.com",
    Subjects: "Algebra",
    Source: "Website",
    EstimatedValue: 140,
    LastContactDate: 46362,
  };
  it("reads a registration as a lead", () => {
    const lead = rowToRecord(TABLES.leads, row);
    expect(lead).toMatchObject({
      id: "REG-abc",
      guardian_name: "Pat Example",
      student_name: "Sam Example",
      pipeline_stage: "enrollment_pending",
      subject_needed: "Algebra",
      lead_source: "website",
      estimated_value: 140,
      last_contact_date: "2026-12-06",
      date_received: "2026-12-01",
    });
  });
  it("writes a stage change with the Sheet's label", () => {
    expect(recordToColumns(TABLES.leads, { pipeline_stage: "consultation" }, false)).toEqual({
      Status: "Consultation Scheduled",
    });
  });
  it("splits names on write and never rewrites the id on update", () => {
    const cols = recordToColumns(TABLES.leads, { id: UUID, guardian_name: "Pat Q Example" }, false);
    expect(cols).toEqual({ ParentFirstName: "Pat Q", ParentLastName: "Example" });
  });
  it("stamps SubmittedAt and the REG id on insert", () => {
    const cols = recordToColumns(
      TABLES.leads,
      { id: UUID, guardian_name: "Pat Example", pipeline_stage: "new_lead", lead_source: "word_of_mouth" },
      true,
    );
    expect(cols.RegistrationID).toBe("REG-3F2A9C1E7B");
    expect(cols.Status).toBe("New Inquiry");
    expect(cols.Source).toBe("Word Of Mouth");
    expect(typeof cols.SubmittedAt).toBe("string");
  });
});

describe("finance", () => {
  it("maps invoice status both ways, including Sheet-only statuses", () => {
    expect(rowToRecord(TABLES.invoices, { InvoiceID: "INV-1", Status: "Void" }).status).toBe("cancelled");
    expect(rowToRecord(TABLES.invoices, { InvoiceID: "INV-1", Status: "Approved" }).status).toBe("draft");
    expect(recordToColumns(TABLES.invoices, { status: "cancelled" }, false).Status).toBe("Void");
    expect(recordToColumns(TABLES.invoices, { status: "partially_paid" }, false).Status).toBe("Partially Paid");
  });
  it("stores adjustments as a discount", () => {
    expect(recordToColumns(TABLES.invoices, { adjustments: -15 }, false).DiscountAmount).toBe(15);
    expect(rowToRecord(TABLES.invoices, { InvoiceID: "INV-1", DiscountAmount: 15 }).adjustments).toBe(-15);
  });
  it("hides voided expenses and maps categories", () => {
    expect(TABLES.expenses.include!({ Status: "Void" })).toBe(false);
    expect(recordToColumns(TABLES.expenses, { category: "office_supplies" }, false).Category).toBe("Office");
    expect(rowToRecord(TABLES.expenses, { ExpenseID: "E", Category: "Banking Fees" }).category).toBe("banking_fees");
    expect(recordToColumns(TABLES.expenses, { recurring_status: "one_time" }, false).RecurringStatus).toBe("One-time");
  });
  it("only shows invoice payments as payments", () => {
    expect(TABLES.payments.include!({ InvoiceID: "", Status: "Received" })).toBe(false);
    expect(TABLES.payments.include!({ InvoiceID: "INV-1", Status: "Reversed" })).toBe(false);
    expect(TABLES.payments.include!({ InvoiceID: "INV-1", Status: "Received" })).toBe(true);
  });
  it("matches free-text payment methods to the dropdown", () => {
    expect(recordToColumns(TABLES.payments, { payment_method: "zelle" }, false).PaymentMethod).toBe("Zelle");
    expect(recordToColumns(TABLES.payments, { payment_method: "bank transfer" }, false).PaymentMethod).toBe("Bank Transfer");
  });
  it("never erases money rows", () => {
    for (const t of ["invoices", "payments", "expenses", "compensation_records"]) {
      expect(TABLES[t].softDelete).toBeDefined();
    }
  });
});

describe("workforce", () => {
  it("reads a tutor as a worker", () => {
    const w = rowToRecord(TABLES.workers, {
      TutorID: "TUT-0006",
      FirstName: "Alex",
      LastName: "Sample",
      Status: "Onboarding",
      HourlyPayRate: 20,
    });
    expect(w).toMatchObject({
      id: "TUT-0006",
      worker_type: "tutor",
      status: "onboarding",
      compensation_type: "hourly",
      compensation_rate: 20,
    });
  });
  it("turns payroll minutes into hours", () => {
    const r = rowToRecord(TABLES.compensation_records, { PayrollID: "PRL-1", PayableMinutes: 90 });
    expect(r.units).toBe(1.5);
    expect(recordToColumns(TABLES.compensation_records, { units: 2 }, false).PayableMinutes).toBe(120);
  });
});

describe("operations", () => {
  it("title-cases labels with the Sheet's exceptions", () => {
    expect(recordToColumns(TABLES.tasks, { status: "to_do" }, false).Status).toBe("To Do");
    expect(recordToColumns(TABLES.vendors, { billing_frequency: "one_time" }, false).BillingFrequency).toBe("One-time");
    expect(recordToColumns(TABLES.documents, { category: "hr" }, false).Category).toBe("HR");
    expect(rowToRecord(TABLES.documents, { DocumentID: "D", Category: "HR" }).category).toBe("hr");
    expect(rowToRecord(TABLES.business_events, { EventID: "E", EventType: "Invoice Cycle" }).event_type).toBe("invoice_cycle");
  });
});
