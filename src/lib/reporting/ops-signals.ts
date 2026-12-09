/**
 * What needs the owner's attention, computed from the live stores. Drives the
 * sidebar counts and the "Needs attention" panel on Home. Pure, so it's tested.
 */

import type { NavCountKey } from "@/components/shell/nav-config";
import type { Lead } from "@/lib/crm/types";
import { effectiveInvoiceStatus } from "@/lib/finance/reporting";
import type { Invoice } from "@/lib/finance/types";
import type { Application, AutomationLogEntry, ContactMessage, OpsException } from "@/lib/office/types";
import { OPEN_EXCEPTION } from "@/lib/office/types";
import type { Session } from "@/lib/tutoring/types";
import { formatCurrency } from "@/lib/utils";

export type Tone = "urgent" | "warn" | "info";

export interface AttentionCard {
  id: string;
  title: string;
  detail: string;
  href: string;
  tone: Tone;
  count: number;
}

export interface OpsInputs {
  sessions: Session[];
  invoices: Invoice[];
  leads: Lead[];
  applications: Application[];
  contacts: ContactMessage[];
  exceptions: OpsException[];
  automationLog: AutomationLogEntry[];
}

export interface OpsSignals {
  counts: Record<NavCountKey, number>;
  cards: AttentionCard[];
}

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const DAY = 86_400_000;

export function opsSignals(d: OpsInputs, ref: string, now = Date.now()): OpsSignals {
  // Only sessions that still feed an invoice or payroll. Old imported sessions marked
  // Not Billable can carry a stale "needs review" flag; they stay findable via the
  // Review filter on the Sessions page but don't count as work to do.
  const toReview = d.sessions.filter(
    (s) =>
      (s.review_status === "needs_review" || s.review_status === "pending_review") &&
      s.billing_status !== "not_billable",
  );
  const drafts = d.invoices.filter((i) => i.status === "draft");
  const overdue = d.invoices.filter((i) => effectiveInvoiceStatus(i, ref) === "overdue");
  const newRegs = d.leads.filter((l) => l.pipeline_stage === "new_lead");
  const newApps = d.applications.filter((a) => a.status === "new_application" || a.status === "under_review");
  const newMsgs = d.contacts.filter((c) => c.status === "new_message" || c.status === "follow_up_needed");
  const openExc = d.exceptions.filter((e) => OPEN_EXCEPTION.has(e.status));
  const highExc = openExc.filter((e) => e.severity === "high");
  const weekAgo = new Date(now - 7 * DAY).toISOString();
  const failures = d.automationLog.filter((l) => l.status === "failed" && (l.event_at ?? "") >= weekAgo);

  const cards: AttentionCard[] = [];
  const add = (c: AttentionCard) => c.count > 0 && cards.push(c);
  add({
    id: "failures",
    title: plural(failures.length, "automation failure"),
    detail: "In the last 7 days. Check what was written before re-running.",
    href: "/system/automation",
    tone: "urgent",
    count: failures.length,
  });
  add({
    id: "overdue",
    title: plural(overdue.length, "overdue invoice"),
    detail: `${formatCurrency(overdue.reduce((t, i) => t + i.balance, 0))} past due`,
    href: "/finance/receivables",
    tone: "urgent",
    count: overdue.length,
  });
  add({
    id: "exceptions",
    title: plural(openExc.length, "open exception"),
    detail: highExc.length ? `${highExc.length} marked high` : "Records the automations couldn't place",
    href: "/system/exceptions",
    tone: highExc.length ? "urgent" : "warn",
    count: openExc.length,
  });
  add({
    id: "drafts",
    title: plural(drafts.length, "draft invoice") + " to send",
    detail: `${formatCurrency(drafts.reduce((t, i) => t + i.total, 0))} ready in Gmail Drafts`,
    href: "/finance/invoices",
    tone: "warn",
    count: drafts.length,
  });
  add({
    id: "sessions",
    title: plural(toReview.length, "session") + " to review",
    detail: "Not billed or paid until approved",
    href: "/tutoring/sessions",
    tone: "warn",
    count: toReview.length,
  });
  add({
    id: "registrations",
    title: plural(newRegs.length, "new registration"),
    detail: "Families waiting to hear back",
    href: "/crm/leads",
    tone: "info",
    count: newRegs.length,
  });
  add({
    id: "applications",
    title: plural(newApps.length, "tutor application"),
    detail: "New or under review",
    href: "/inbox/applications",
    tone: "info",
    count: newApps.length,
  });
  add({
    id: "messages",
    title: plural(newMsgs.length, "message") + " to answer",
    detail: "From the website contact form",
    href: "/inbox/messages",
    tone: "info",
    count: newMsgs.length,
  });

  return {
    counts: {
      sessionsToReview: toReview.length,
      draftInvoices: drafts.length,
      overdueInvoices: overdue.length,
      newRegistrations: newRegs.length,
      newApplications: newApps.length,
      newMessages: newMsgs.length,
      openExceptions: openExc.length,
    },
    cards,
  };
}

export interface WeekStats {
  sessions: number;
  hours: number;
  lastWeekSessions: number;
  activeStudents: number;
  activeAssignments: number;
}

/** Sunday of the week holding `ref` (YYYY-MM-DD). */
export function weekStart(ref: string): string {
  const d = new Date(ref + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

/** Held sessions this week (Sunday to today) vs. the same days last week, plus active counts. */
export function weekStats(
  sessions: Session[],
  students: { status?: string }[],
  assignments: { status?: string }[],
  ref: string,
): WeekStats {
  const start = weekStart(ref);
  const prev = new Date(start + "T00:00:00Z");
  prev.setUTCDate(prev.getUTCDate() - 7);
  const prevStart = prev.toISOString().slice(0, 10);
  const sameDay = new Date(ref + "T00:00:00Z");
  sameDay.setUTCDate(sameDay.getUTCDate() - 7);
  const prevEnd = sameDay.toISOString().slice(0, 10);
  const held = sessions.filter((s) => s.attendance_status === "completed" && s.session_date);
  const thisWeek = held.filter((s) => s.session_date! >= start && s.session_date! <= ref);
  const lastWeek = held.filter((s) => s.session_date! >= prevStart && s.session_date! <= prevEnd);
  const minutes = thisWeek.reduce((t, s) => t + (s.actual_minutes ?? 0), 0);
  return {
    sessions: thisWeek.length,
    hours: Math.round((minutes / 60) * 10) / 10,
    lastWeekSessions: lastWeek.length,
    activeStudents: students.filter((s) => s.status === "active").length,
    activeAssignments: assignments.filter((a) => a.status === "active").length,
  };
}
