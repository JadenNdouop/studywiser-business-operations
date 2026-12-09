import { describe, expect, it } from "vitest";

import { opsSignals, weekStart, weekStats, type OpsInputs } from "./ops-signals";

const empty: OpsInputs = { sessions: [], invoices: [], leads: [], applications: [], contacts: [], exceptions: [], automationLog: [] };
const inv = (status: string, due: string, balance: number, total = balance) =>
  ({ id: status + due, status, due_date: due, balance, total }) as never;

describe("opsSignals", () => {
  it("is all clear with no data", () => {
    const s = opsSignals(empty, "2026-12-09");
    expect(s.cards).toEqual([]);
    expect(Object.values(s.counts).every((n) => n === 0)).toBe(true);
  });

  it("counts what needs attention, most urgent first", () => {
    const s = opsSignals(
      {
        ...empty,
        sessions: [{ id: "a", review_status: "needs_review" }, { id: "b", review_status: "approved" }] as never,
        invoices: [inv("draft", "2026-12-13", 50), inv("sent", "2026-12-01", 80), inv("paid", "2026-11-01", 0, 40)],
        leads: [{ id: "l", pipeline_stage: "new_lead" }] as never,
        exceptions: [
          { id: "e1", status: "open", severity: "high" },
          { id: "e2", status: "resolved", severity: "high" },
        ],
        automationLog: [
          { id: "x", status: "failed", event_at: "2026-12-08T10:00:00Z" },
          { id: "y", status: "failed", event_at: "2026-11-01T10:00:00Z" },
        ],
      },
      "2026-12-09",
      Date.parse("2026-12-09T12:00:00Z"),
    );
    expect(s.counts).toMatchObject({ sessionsToReview: 1, draftInvoices: 1, overdueInvoices: 1, newRegistrations: 1, openExceptions: 1 });
    expect(s.cards.map((c) => c.id)).toEqual(["failures", "overdue", "exceptions", "drafts", "sessions", "registrations"]);
    expect(s.cards.find((c) => c.id === "overdue")?.detail).toBe("$80 past due");
    expect(s.cards.find((c) => c.id === "exceptions")?.tone).toBe("urgent");
  });
});

describe("weekStats", () => {
  it("counts held sessions Sunday to today against the same days last week", () => {
    const s = (d: string, a = "completed", m = 60) => ({ id: d + a, session_date: d, attendance_status: a, actual_minutes: m }) as never;
    const w = weekStats(
      [s("2026-12-06"), s("2026-12-08", "completed", 90), s("2026-12-08", "no_show"), s("2026-12-02"), s("2026-12-04"), s("2026-11-29"), s("2026-12-10")],
      [{ status: "active" }, { status: "inactive" }],
      [{ status: "active" }],
      "2026-12-09",
    );
    expect(weekStart("2026-12-09")).toBe("2026-12-06");
    expect(w).toEqual({ sessions: 2, hours: 2.5, lastWeekSessions: 2, activeStudents: 1, activeAssignments: 1 });
  });
});
