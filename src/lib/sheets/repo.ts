/**
 * Server-side reads and writes against the Operations Database Sheet, in the
 * dashboard's shapes. Called only from the /api/db route handler.
 */

import {
  appendRows,
  clearRows,
  deleteRows,
  readTab,
  readTabs,
  tableEndRow,
  writeCells,
  writeRows,
  type Cell,
} from "./google";
import { isoDateToSerial, readDate, readNum, readText, snake, title, toSheetId } from "./convert";
import {
  TABLES,
  filterValue,
  recordToColumns,
  rowToRecord,
  type Rec,
  type RowObj,
  type TableDef,
  type VirtualTable,
} from "./schema";

export interface Filter {
  field: string;
  op: "eq" | "in";
  value: unknown;
}

interface LoadedRow {
  rowNumber: number; // 1-based, as in the Sheet
  row: RowObj;
}

interface LoadedTab {
  headers: string[];
  rows: LoadedRow[];
  /** 1-based numbers of rows that are completely empty, up to the last data row. */
  emptyRows: number[];
  /** Number of the last non-empty row (1 = header only). */
  lastRow: number;
}

/** Every tab the dashboard uses, read together in a single request. */
const ALL_TABS = [
  ...new Set([...Object.values(TABLES).map((t) => t.tab), "Payments", "Tutors", "Tutor Payroll"]),
];

/**
 * Google allows about 60 reads a minute for this app, and one dashboard load
 * asks for ~25 tables. So reads share one snapshot of the whole Sheet (one
 * request), kept for a few seconds and dropped after every write. Writes
 * always read their own tab fresh, so row numbers are never stale.
 */
const SNAPSHOT_MS = 15_000;
let snapshot: { at: number; data: Promise<Record<string, Cell[][]>> } | null = null;

function snapshotValues(): Promise<Record<string, Cell[][]>> {
  if (!snapshot || Date.now() - snapshot.at > SNAPSHOT_MS) {
    const data = readTabs(ALL_TABS);
    snapshot = { at: Date.now(), data };
    data.catch(() => {
      if (snapshot?.data === data) snapshot = null;
    });
  }
  return snapshot.data;
}

/** Forget the shared snapshot (after a write, or in tests). */
export function invalidateSnapshot(): void {
  snapshot = null;
}

async function loadTab(tab: string, opts: { fresh?: boolean } = {}): Promise<LoadedTab> {
  const values = opts.fresh ? await readTab(tab) : ((await snapshotValues())[tab] ?? (await readTab(tab)));
  return parseTab(values);
}

function parseTab(values: Cell[][]): LoadedTab {
  const headers = (values[0] ?? []).map((h) => String(h ?? "").trim());
  const rows: LoadedRow[] = [];
  const emptyRows: number[] = [];
  for (let i = 1; i < values.length; i++) {
    const cells = values[i] ?? [];
    if (cells.every((c) => c === "" || c === null || c === undefined)) emptyRows.push(i + 1);
    // Every tab keeps its record ID in the first column. A row without one
    // (blank, or a stray value typed further down) isn't a record.
    if (cells[0] === undefined || cells[0] === null || String(cells[0]).trim() === "") continue;
    const row: RowObj = {};
    headers.forEach((h, j) => (row[h] = cells[j] ?? ""));
    rows.push({ rowNumber: i + 1, row });
  }
  return { headers, rows, emptyRows, lastRow: values.length };
}

/**
 * Put new rows into empty rows inside the tab's Table first (step-1 tabs
 * start with one blank row), then append the rest below.
 */
async function placeRows(tab: string, loaded: LoadedTab, rows: Cell[][]): Promise<void> {
  const end = await tableEndRow(tab);
  const free = [
    ...loaded.emptyRows,
    ...Array.from({ length: Math.max(0, end - loaded.lastRow) }, (_, i) => loaded.lastRow + 1 + i),
  ].filter((r) => r <= end);
  const inPlace = rows.slice(0, free.length).map((values, i) => ({ row: free[i], values }));
  await writeRows(tab, inPlace);
  await appendRows(tab, rows.slice(free.length));
}

function matches(def: TableDef, rec: Rec, filters: Filter[]): boolean {
  return filters.every((f) => {
    const have = rec[f.field] === undefined || rec[f.field] === null ? "" : String(rec[f.field]);
    if (f.op === "in") {
      const list = Array.isArray(f.value) ? f.value : [f.value];
      return list.some((v) => filterValue(def, f.field, v) === have);
    }
    return filterValue(def, f.field, f.value) === have;
  });
}

function toRowArray(headers: string[], cols: RowObj): Cell[] {
  return headers.map((h) => (h in cols ? cols[h] : ""));
}

function unknownColumns(headers: string[], cols: RowObj): string[] {
  return Object.keys(cols).filter((c) => !headers.includes(c));
}

// ---------------------------------------------------------------------------
// Plain tables
// ---------------------------------------------------------------------------

async function selectPlain(def: TableDef): Promise<Rec[]> {
  const { rows } = await loadTab(def.tab);
  return rows.filter((r) => !def.include || def.include(r.row)).map((r) => rowToRecord(def, r.row));
}

async function insertPlain(def: TableDef, values: Rec[]): Promise<void> {
  const loaded = await loadTab(def.tab, { fresh: true });
  const { headers } = loaded;
  const out = values.map((v) => {
    const cols = recordToColumns(def, v, true);
    const missing = unknownColumns(headers, cols);
    if (missing.length) throw new Error(`${def.tab} is missing column(s): ${missing.join(", ")}`);
    return toRowArray(headers, cols);
  });
  await placeRows(def.tab, loaded, out);
}

async function matchingRows(def: TableDef, filters: Filter[]) {
  const loaded = await loadTab(def.tab, { fresh: true });
  const hits = loaded.rows.filter((r) => matches(def, rowToRecord(def, r.row), filters));
  return { ...loaded, hits };
}

async function updatePlain(def: TableDef, patch: Rec, filters: Filter[]): Promise<void> {
  if (filters.length === 0) throw new Error("Refusing to update without a filter");
  const { headers, hits } = await matchingRows(def, filters);
  const cols = recordToColumns(def, patch, false);
  const cells = hits.flatMap((h) =>
    Object.entries(cols)
      .filter(([c]) => headers.includes(c))
      .map(([c, value]) => ({ tab: def.tab, row: h.rowNumber, col: headers.indexOf(c), value })),
  );
  await writeCells(cells);
}

async function deletePlain(def: TableDef, filters: Filter[]): Promise<void> {
  if (filters.length === 0) throw new Error("Refusing to delete without a filter");
  const { headers, hits, rows } = await matchingRows(def, filters);
  if (hits.length === 0) return;
  if (def.softDelete) {
    const col = headers.indexOf(def.softDelete.col);
    if (col < 0) throw new Error(`${def.tab} has no ${def.softDelete.col} column`);
    await writeCells(
      hits.map((h) => ({ tab: def.tab, row: h.rowNumber, col, value: def.softDelete!.value })),
    );
    return;
  }
  for (const c of def.cascade ?? []) {
    const ids = hits.map((h) => rowToRecord(def, h.row).id);
    await deletePlain(TABLES[c.table], [{ field: c.field, op: "in", value: ids }]);
  }
  // A Table can't lose its last row, so when every record goes, the last
  // one is emptied instead of removed.
  const nums = hits.map((h) => h.rowNumber);
  if (hits.length >= rows.length) {
    const keep = nums.sort((a, b) => a - b).shift()!;
    await clearRows(def.tab, [keep], headers.length);
  }
  await deleteRows(def.tab, nums);
}

// ---------------------------------------------------------------------------
// Virtual tables
// ---------------------------------------------------------------------------

const REVENUE_CATEGORIES = ["tutoring", "consultation", "educational_services", "other"];

/** "[Consultation] Intro call" → category + description. */
function parseRevenueNotes(notes: string | undefined) {
  const m = /^\[([^\]]+)\]\s*([\s\S]*)$/.exec(notes ?? "");
  if (m && REVENUE_CATEGORIES.includes(snake(m[1]))) {
    return { category: snake(m[1]), description: m[2] || undefined };
  }
  return { category: "other", description: notes || undefined };
}

async function selectRevenue(): Promise<Rec[]> {
  const { rows } = await loadTab("Payments");
  return rows
    .filter((r) => r.row.Status !== "Refunded" && r.row.Status !== "Reversed")
    .map(({ row }) => {
      const id = readText(row.PaymentID) ?? "";
      const date = readDate(row.PaymentDate) ?? "";
      const fromInvoice = !!row.InvoiceID;
      const parsed = fromInvoice
        ? { category: "tutoring", description: `Payment for ${row.InvoiceID}` }
        : parseRevenueNotes(readText(row.Notes));
      return {
        id,
        date,
        client_id: readText(row.ParentID),
        category: parsed.category,
        description: parsed.description,
        amount: readNum(row.Amount) ?? 0,
        source: fromInvoice ? "invoice_payment" : "manual",
        payment_id: fromInvoice ? id : undefined,
        created_at: date ? `${date}T00:00:00.000Z` : "",
      };
    });
}

async function insertRevenue(values: Rec[]): Promise<void> {
  // Invoice-payment revenue is the Payments row itself; only manual entries
  // need a row of their own (a Payments row with no invoice).
  const manual = values.filter((v) => v.source !== "invoice_payment");
  if (manual.length === 0) return;
  const loaded = await loadTab("Payments", { fresh: true });
  const { headers } = loaded;
  await placeRows(
    "Payments",
    loaded,
    manual.map((v) =>
      toRowArray(headers, {
        PaymentID: toSheetId("PAY", v.id),
        ParentID: toSheetId("PAR", v.client_id),
        PaymentDate: isoDateToSerial(String(v.date ?? new Date().toISOString().slice(0, 10))),
        Amount: Number(v.amount) || 0,
        Currency: "USD",
        Status: "Received",
        VerifiedBy: "Manual Entry",
        Notes: `[${title(String(v.category ?? "other"))}] ${v.description ?? ""}`.trim(),
      }),
    ),
  );
}

async function deleteRevenue(filters: Filter[]): Promise<void> {
  const byId = filters.find((f) => f.field === "id" && f.op === "eq");
  // Deleting by payment_id happens alongside deleting the payments
  // themselves, which already removes them.
  if (!byId) return;
  const target = toSheetId("PAY", byId.value);
  const { rows, headers } = await loadTab("Payments", { fresh: true });
  const col = headers.indexOf("Status");
  const hits = rows.filter((r) => String(r.row.PaymentID) === target && !r.row.InvoiceID);
  await writeCells(hits.map((h) => ({ tab: "Payments", row: h.rowNumber, col, value: "Reversed" })));
}

async function selectTutorDetails(): Promise<Rec[]> {
  const { rows } = await loadTab("Tutors");
  return rows.map(({ row }) => ({
    worker_id: readText(row.TutorID),
    documentation_status: readText(row.BackgroundCheckStatus),
  }));
}

async function writeTutorDetails(values: Rec[]): Promise<void> {
  for (const v of values) {
    if (!("documentation_status" in v)) continue;
    await updatePlain(
      TABLES.workers,
      { documentation_status: v.documentation_status ?? "" },
      [{ field: "id", op: "eq", value: v.worker_id }],
    );
  }
}

/** Tutor payouts are payroll rows sharing a PaymentBatchID. */
async function selectWorkerPayments(): Promise<{ payments: Rec[]; items: Rec[] }> {
  const { rows } = await loadTab("Tutor Payroll");
  const payments = new Map<string, Rec>();
  const items: Rec[] = [];
  for (const { row } of rows) {
    const batch = readText(row.PaymentBatchID);
    // Only money actually sent: the Monday payroll gives lines a batch ID while they are still unpaid.
    if (!batch || row.Status !== "Paid") continue;
    const paid = readNum(row.AmountPaid) ?? readNum(row.AmountOwed) ?? 0;
    const p =
      payments.get(batch) ??
      ({
        id: batch,
        worker_id: readText(row.TutorID),
        payment_date: readDate(row.PaymentDate) ?? "",
        amount: 0,
        payment_method: readText(row.PaymentMethod),
        reference_number: readText(row.TransactionReference),
        created_at: readDate(row.PaymentDate) ? `${readDate(row.PaymentDate)}T00:00:00.000Z` : "",
      } as Rec);
    p.amount = Math.round(((p.amount as number) + paid) * 100) / 100;
    payments.set(batch, p);
    items.push({
      id: `${readText(row.PayrollID)}:paid`,
      worker_payment_id: batch,
      compensation_record_id: readText(row.PayrollID),
      amount: paid,
    });
  }
  return { payments: [...payments.values()], items };
}

async function insertWorkerPayments(values: Rec[]): Promise<void> {
  const def = TABLES.compensation_records;
  for (const v of values) {
    const recordIds = (v.record_ids as unknown[]) ?? [];
    if (recordIds.length === 0) continue;
    const { headers, hits } = await matchingRows(def, [
      { field: "id", op: "in", value: recordIds },
    ]);
    const batch = toSheetId("TPB", v.id);
    const col = (c: string) => headers.indexOf(c);
    const cells = hits.flatMap((h) => [
      { col: col("AmountPaid"), value: (readNum(h.row.AmountOwed) ?? 0) as Cell },
      { col: col("PaymentDate"), value: isoDateToSerial(String(v.payment_date ?? "")) as Cell },
      { col: col("PaymentMethod"), value: (v.payment_method ?? "") as Cell },
      { col: col("TransactionReference"), value: (v.reference_number ?? "") as Cell },
      { col: col("PaymentBatchID"), value: batch as Cell },
      { col: col("Status"), value: "Paid" as Cell },
    ].filter((c) => c.col >= 0).map((c) => ({ ...c, tab: def.tab, row: h.rowNumber })));
    await writeCells(cells);
  }
}

/** Undo a payout: the payroll rows go back to unpaid. */
async function deleteWorkerPayments(filters: Filter[]): Promise<void> {
  const def = TABLES.compensation_records;
  const { headers, rows } = await loadTab(def.tab, { fresh: true });
  const byId = filters.find((f) => f.field === "id");
  const byWorker = filters.find((f) => f.field === "worker_id");
  const hits = rows.filter(({ row }) => {
    const batch = readText(row.PaymentBatchID);
    if (!batch) return false;
    if (byId) return batch === toSheetId("TPB", byId.value);
    if (byWorker) return String(row.TutorID) === toSheetId("TUT", byWorker.value);
    return false;
  });
  const col = (c: string) => headers.indexOf(c);
  const cells = hits.flatMap((h) =>
    (
      [
        ["AmountPaid", ""],
        ["PaymentDate", ""],
        ["PaymentMethod", ""],
        ["TransactionReference", ""],
        ["PaymentBatchID", ""],
        ["Status", "Approved"],
      ] as const
    )
      .filter(([c]) => col(c) >= 0)
      .map(([c, value]) => ({ tab: def.tab, row: h.rowNumber, col: col(c), value })),
  );
  await writeCells(cells);
}

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

export async function select(table: string): Promise<Rec[]> {
  switch (table as VirtualTable) {
    case "revenue":
      return selectRevenue();
    case "tutor_details":
      return selectTutorDetails();
    case "worker_payments":
      return (await selectWorkerPayments()).payments;
    case "worker_payment_items":
      return (await selectWorkerPayments()).items;
  }
  if (table === "expenses") return [...(await selectPlain(TABLES.expenses)), ...(await selectPayrollExpenses())];
  return selectPlain(TABLES[table]);
}

/**
 * Paid tutor payroll is money out, so each payout shows as a "Tutor pay" expense.
 * Read-only: these live on Tutor Payroll, not the Expenses tab.
 */
async function selectPayrollExpenses(): Promise<Rec[]> {
  const [{ payments, items }, tutors] = await Promise.all([selectWorkerPayments(), loadTab("Tutors")]);
  const names = new Map(
    tutors.rows.map(({ row }) => [
      readText(row.TutorID),
      [readText(row.FirstName), readText(row.LastName)].filter(Boolean).join(" "),
    ]),
  );
  const count = new Map<string, number>();
  for (const i of items) count.set(i.worker_payment_id as string, (count.get(i.worker_payment_id as string) ?? 0) + 1);
  return payments
    .filter((p) => p.payment_date && (p.amount as number) > 0)
    .map((p) => {
      const n = count.get(p.id as string) ?? 0;
      return {
        id: `PAYROLL-${p.id}`,
        source: "payroll",
        payee: names.get(p.worker_id as string) || (p.worker_id as string) || "Tutor",
        date: p.payment_date,
        category: "tutor_compensation",
        description: `Tutor pay · ${n} session${n === 1 ? "" : "s"}`,
        amount: p.amount,
        payment_method: p.payment_method,
        recurring_status: "one_time",
        payment_status: "paid",
        payment_date: p.payment_date,
        notes: "From Tutor Payroll",
        created_at: p.created_at,
        updated_at: p.created_at,
      };
    });
}

export async function insert(table: string, values: Rec[]): Promise<void> {
  try {
    return await insertInner(table, values);
  } finally {
    invalidateSnapshot();
  }
}

async function insertInner(table: string, values: Rec[]): Promise<void> {
  switch (table as VirtualTable) {
    case "revenue":
      return insertRevenue(values);
    case "tutor_details":
      return writeTutorDetails(values);
    case "worker_payments":
      return insertWorkerPayments(values);
    case "worker_payment_items":
      return; // written as part of worker_payments
  }
  return insertPlain(TABLES[table], values);
}

export async function upsert(table: string, values: Rec[]): Promise<void> {
  if (table !== "tutor_details") throw new Error(`upsert is not supported for ${table}`);
  try {
    return await writeTutorDetails(values);
  } finally {
    invalidateSnapshot();
  }
}

export async function update(table: string, patch: Rec, filters: Filter[]): Promise<void> {
  if (!(table in TABLES)) throw new Error(`update is not supported for ${table}`);
  try {
    return await updatePlain(TABLES[table], patch, filters);
  } finally {
    invalidateSnapshot();
  }
}

export async function remove(table: string, filters: Filter[]): Promise<void> {
  try {
    return await removeInner(table, filters);
  } finally {
    invalidateSnapshot();
  }
}

async function removeInner(table: string, filters: Filter[]): Promise<void> {
  switch (table as VirtualTable) {
    case "revenue":
      return deleteRevenue(filters);
    case "tutor_details":
    case "worker_payment_items":
      return; // nothing of their own to delete
    case "worker_payments":
      return deleteWorkerPayments(filters);
  }
  return deletePlain(TABLES[table], filters);
}
