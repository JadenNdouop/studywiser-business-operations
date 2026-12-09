/**
 * Runs the server-side Sheet logic against an in-memory fake Sheet, so the
 * read/insert/update/delete paths are exercised without Google credentials.
 * All data here is made up.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Cell = string | number | boolean | null;
const tabs: Record<string, Cell[][]> = {};
/** Last row of each tab's Table (defaults to the last row with data). */
const tableEnd: Record<string, number> = {};

vi.mock("./google", () => ({
  // Like the real API: trailing empty rows are not returned.
  readTab: async (tab: string) => {
    const rows = tabs[tab].map((r) => [...r]);
    while (rows.length > 1 && rows[rows.length - 1].every((c) => c === "" || c === null)) rows.pop();
    return rows;
  },
  readTabs: async (names: string[]) => {
    const out: Record<string, Cell[][]> = {};
    for (const n of names) if (tabs[n]) out[n] = tabs[n].map((r) => [...r]);
    return out;
  },
  tableEndRow: async (tab: string) => tableEnd[tab] ?? tabs[tab].length,
  writeRows: async (tab: string, rows: { row: number; values: Cell[] }[]) => {
    for (const r of rows) {
      while (tabs[tab].length < r.row) tabs[tab].push([]);
      tabs[tab][r.row - 1] = [...r.values];
    }
  },
  clearRows: async (tab: string, rows: number[], width: number) => {
    for (const r of rows) tabs[tab][r - 1] = Array.from({ length: width }, () => "");
  },
  appendRows: async (tab: string, rows: Cell[][]) => {
    tabs[tab].push(...rows);
  },
  writeCells: async (cells: { tab: string; row: number; col: number; value: Cell }[]) => {
    for (const c of cells) {
      const r = tabs[c.tab][c.row - 1];
      while (r.length <= c.col) r.push("");
      r[c.col] = c.value;
    }
  },
  deleteRows: async (tab: string, rows: number[]) => {
    for (const r of [...rows].sort((a, b) => b - a)) tabs[tab].splice(r - 1, 1);
  },
}));

import * as repo from "./repo";

const UUID = "3f2a9c1e-7b4d-4e2a-9c1e-7b4d4e2a9c1e";

beforeEach(() => {
  repo.invalidateSnapshot();
  for (const k of Object.keys(tableEnd)) delete tableEnd[k];
  tabs.Parents = [
    ["ParentID", "FirstName", "LastName", "Email", "Status", "DateAdded", "UpdatedAt", "AcquisitionSource", "BillingNotes", "Notes", "Phone"],
    ["PAR-0001", "Pat", "Example", "pat@example.com", "Active", "2026-11-01", "", "", "", "", ""],
  ];
  tabs.Invoices = [
    ["InvoiceID", "ParentID", "IssueDate", "DueDate", "Currency", "Subtotal", "DiscountAmount", "TaxAmount", "TotalAmount", "AmountPaid", "BalanceDue", "Status", "SentAt", "Notes"],
  ];
  tabs["Invoice Items"] = [
    ["InvoiceItemID", "InvoiceID", "SessionID", "ItemType", "Description", "Quantity", "UnitRate", "Amount"],
  ];
  tabs.Payments = [
    ["PaymentID", "ParentID", "InvoiceID", "PaymentDate", "Amount", "Currency", "PaymentMethod", "TransactionReference", "Status", "Notes", "VerifiedBy"],
  ];
  tabs["Tutor Payroll"] = [
    ["PayrollID", "TutorID", "PayPeriodStart", "PayPeriodEnd", "PayableMinutes", "HourlyRate", "AmountOwed", "AmountPaid", "PaymentDate", "PaymentMethod", "TransactionReference", "PaymentBatchID", "Status", "Notes"],
    ["PRL-1", "TUT-0006", 46361, 46367, 120, 20, 40, "", "", "", "", "", "Approved", ""],
    ["PRL-2", "TUT-0006", 46361, 46367, 60, 20, 20, "", "", "", "", "", "Approved", ""],
  ];
});

describe("plain tables", () => {
  it("reads, updates by id and hard-deletes a client", async () => {
    expect((await repo.select("clients"))[0]).toMatchObject({ id: "PAR-0001", family_name: "Example" });
    await repo.update("clients", { status: "paused", notes: "test" }, [{ field: "id", op: "eq", value: "PAR-0001" }]);
    const row = tabs.Parents[1];
    expect(row[4]).toBe("Paused");
    expect(row[9]).toBe("test");
    expect(row[0]).toBe("PAR-0001");
    await repo.remove("clients", [{ field: "id", op: "eq", value: "PAR-0001" }]);
    // It was the only row, so it's emptied rather than removed.
    expect(await repo.select("clients")).toHaveLength(0);
  });

  it("refuses updates and deletes with no filter", async () => {
    await expect(repo.update("clients", { notes: "x" }, [])).rejects.toThrow();
    await expect(repo.remove("clients", [])).rejects.toThrow();
  });

  it("inserts an invoice and its items under the same Sheet id, then voids instead of deleting", async () => {
    await repo.insert("invoices", [
      { id: UUID, client_id: "PAR-0001", issue_date: "2026-12-13", subtotal: 70, adjustments: 0, total: 70, amount_paid: 0, balance: 70, status: "draft", invoice_number: "SW-2026-0001" },
    ]);
    await repo.insert("invoice_items", [{ id: "a1b2c3d4-0000-4000-8000-000000000000", invoice_id: UUID, description: "2h algebra", quantity: 2, rate: 35, amount: 70 }]);
    expect(tabs.Invoices[1][0]).toBe("INV-3F2A9C1E7B");
    expect(tabs.Invoices[1][11]).toBe("Draft");
    expect(tabs["Invoice Items"][1][1]).toBe("INV-3F2A9C1E7B");

    // The dashboard still holds the uuid until it reloads; it must hit the same row.
    await repo.update("invoices", { status: "sent" }, [{ field: "id", op: "eq", value: UUID }]);
    expect(tabs.Invoices[1][11]).toBe("Sent");
    expect(tabs.Invoices[1][12]).not.toBe("");

    await repo.remove("invoices", [{ field: "id", op: "eq", value: UUID }]);
    expect(tabs.Invoices).toHaveLength(2);
    expect(tabs.Invoices[1][11]).toBe("Void");
    expect(await repo.select("invoices")).toHaveLength(0);
  });
});

describe("Tables with blank rows", () => {
  it("fills the blank first row of a new tab instead of leaving a gap", async () => {
    tabs["Calendar Events"] = [["EventID", "Title", "EventType", "EventDate", "Notes", "CreatedAt"], ["", "", "", "", "", ""]];
    tableEnd["Calendar Events"] = 2;
    await repo.insert("business_events", [{ id: UUID, title: "Test", event_date: "2026-12-08" }]);
    await repo.insert("business_events", [{ id: "e2", title: "Second" }]);
    expect(tabs["Calendar Events"].map((r) => r[0])).toEqual(["EventID", "EVT-3F2A9C1E7B", "e2"]);
  });

  it("empties the last record instead of deleting the Table's only row", async () => {
    tabs["Calendar Events"] = [["EventID", "Title"], ["e1", "Only"]];
    await repo.remove("business_events", [{ field: "id", op: "eq", value: "e1" }]);
    expect(tabs["Calendar Events"]).toEqual([["EventID", "Title"], ["", ""]]);
  });
});

describe("virtual tables", () => {
  it("shows invoice payments as payments and as revenue, manual revenue only as revenue", async () => {
    await repo.insert("payments", [{ id: UUID, invoice_id: "INV-1", client_id: "PAR-0001", amount: 70, payment_date: "2026-12-14", payment_method: "zelle" }]);
    await repo.insert("revenue", [
      { id: "r1", source: "invoice_payment", amount: 70 },
      { id: "b1b2c3d4-0000-4000-8000-000000000000", source: "manual", category: "consultation", description: "Intro session", amount: 25, date: "2026-12-14" },
    ]);
    expect(tabs.Payments).toHaveLength(3);
    // Nothing from the bank backs a payment typed in on the dashboard.
    expect(tabs.Payments.slice(1).map((r) => r[10])).toEqual(["Manual Entry", "Manual Entry"]);
    expect(await repo.select("payments")).toHaveLength(1);
    const revenue = await repo.select("revenue");
    expect(revenue.map((r) => [r.source, r.category, r.amount])).toEqual([
      ["invoice_payment", "tutoring", 70],
      ["manual", "consultation", 25],
    ]);
    await repo.remove("revenue", [{ field: "id", op: "eq", value: "b1b2c3d4-0000-4000-8000-000000000000" }]);
    expect((await repo.select("revenue")).map((r) => r.source)).toEqual(["invoice_payment"]);
  });

  it("pays tutor payroll rows as one batch and can undo it", async () => {
    await repo.insert("worker_payments", [
      { id: UUID, worker_id: "TUT-0006", payment_date: "2026-12-14", payment_method: "Zelle", record_ids: ["PRL-1", "PRL-2"] },
    ]);
    const [payment] = await repo.select("worker_payments");
    expect(payment).toMatchObject({ id: "TPB-3F2A9C1E7B", worker_id: "TUT-0006", amount: 60, payment_date: "2026-12-14" });
    expect(await repo.select("worker_payment_items")).toHaveLength(2);
    expect(tabs["Tutor Payroll"][1][12]).toBe("Paid");

    await repo.remove("worker_payments", [{ field: "id", op: "eq", value: UUID }]);
    expect(await repo.select("worker_payments")).toHaveLength(0);
    expect(tabs["Tutor Payroll"][1][12]).toBe("Approved");
    expect(tabs["Tutor Payroll"][1][7]).toBe("");
  });
});
