"use client";

/**
 * Browser-side stand-in for the Supabase query builder, covering exactly the
 * calls the stores make (select/order, insert, update/delete with eq/in,
 * upsert). Each query goes to /api/db/[table], which reads and writes the
 * Google Sheet. Resolves to { data, error } like Supabase does.
 */

// Rows are untyped here, as they are from Supabase; each store casts them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = any;
type Filter = { field: string; op: "eq" | "in"; value: unknown };
type Result = { data: Rec[] | null; error: { message: string } | null };

async function post(table: string, body: unknown): Promise<Result> {
  try {
    const res = await fetch(`/api/db/${table}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { data: null, error: { message: json.error ?? `HTTP ${res.status}` } };
    return { data: null, error: null };
  } catch (err) {
    return { data: null, error: { message: err instanceof Error ? err.message : String(err) } };
  }
}

class Query implements PromiseLike<Result> {
  private filters: Filter[] = [];
  private orders: { field: string; ascending: boolean }[] = [];

  constructor(
    private table: string,
    private action: "select" | "insert" | "update" | "delete" | "upsert",
    private values?: unknown,
  ) {}

  eq(field: string, value: unknown) {
    this.filters.push({ field, op: "eq", value });
    return this;
  }
  in(field: string, value: unknown[]) {
    this.filters.push({ field, op: "in", value });
    return this;
  }
  order(field: string, opts?: { ascending?: boolean }) {
    this.orders.push({ field, ascending: opts?.ascending ?? true });
    return this;
  }

  private async run(): Promise<Result> {
    if (this.action !== "select") {
      return post(this.table, { action: this.action, values: this.values, filters: this.filters });
    }
    try {
      const res = await fetch(`/api/db/${this.table}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return { data: null, error: { message: json.error ?? `HTTP ${res.status}` } };
      let rows = (json.data ?? []) as Rec[];
      rows = rows.filter((r) =>
        this.filters.every((f) =>
          f.op === "in"
            ? (f.value as unknown[]).map(String).includes(String(r[f.field]))
            : String(r[f.field]) === String(f.value),
        ),
      );
      for (const o of [...this.orders].reverse()) {
        rows = [...rows].sort((a, b) => {
          const x = String(a[o.field] ?? "");
          const y = String(b[o.field] ?? "");
          return o.ascending ? x.localeCompare(y) : y.localeCompare(x);
        });
      }
      return { data: rows, error: null };
    } catch (err) {
      return { data: null, error: { message: err instanceof Error ? err.message : String(err) } };
    }
  }

  then<A = Result, B = never>(
    onfulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.run().then(onfulfilled, onrejected);
  }
}

class Table {
  constructor(private name: string) {}
  /** Columns are ignored: every field comes back. */
  select(columns?: string) {
    void columns;
    return new Query(this.name, "select");
  }
  insert(values: unknown) {
    return new Query(this.name, "insert", values);
  }
  update(values: unknown) {
    return new Query(this.name, "update", values);
  }
  delete() {
    return new Query(this.name, "delete");
  }
  /** Conflict options are ignored; the server knows each table's key. */
  upsert(values: unknown, options?: unknown) {
    void options;
    return new Query(this.name, "upsert", values);
  }
}

export function createSheetClient() {
  return { from: (table: string) => new Table(table) };
}
export type SheetClient = ReturnType<typeof createSheetClient>;
