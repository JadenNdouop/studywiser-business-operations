/**
 * /api/db/[table] — the dashboard's data, read from and written to the
 * Operations Database Google Sheet (see src/lib/sheets).
 *
 *   GET   → { data: Rec[] }
 *   POST  { action: "insert" | "upsert", values: Rec | Rec[] }
 *         { action: "update", values: Rec, filters: Filter[] }
 *         { action: "delete", filters: Filter[] }
 *
 * Signed-in users only. Supabase is still used for login.
 */

import type { NextRequest } from "next/server";

import { DEMO_MODE } from "@/lib/demo-mode";
import { SheetsConfigError } from "@/lib/sheets/google";
import * as repo from "@/lib/sheets/repo";
import { READ_ONLY_TABLES, isKnownTable } from "@/lib/sheets/schema";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function guard(table: string): Promise<Response | null> {
  if (DEMO_MODE) return Response.json({ error: "Demo mode has no backend" }, { status: 400 });
  if (!isKnownTable(table)) return Response.json({ error: `Unknown table ${table}` }, { status: 404 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  return null;
}

function fail(err: unknown): Response {
  const message = err instanceof Error ? err.message : String(err);
  console.error("[api/db]", message);
  return Response.json(
    { error: message },
    { status: err instanceof SheetsConfigError ? 503 : 500 },
  );
}

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/db/[table]">) {
  const { table } = await ctx.params;
  const blocked = await guard(table);
  if (blocked) return blocked;
  try {
    return Response.json({ data: await repo.select(table) });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/db/[table]">) {
  const { table } = await ctx.params;
  const blocked = await guard(table);
  if (blocked) return blocked;
  if (READ_ONLY_TABLES.has(table)) {
    return Response.json({ error: `${table} is read-only here; change it in the Sheet` }, { status: 405 });
  }
  let body: { action?: string; values?: unknown; filters?: repo.Filter[] };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const list = (v: unknown) =>
    (Array.isArray(v) ? v : v ? [v] : []) as Record<string, unknown>[];
  const filters = Array.isArray(body.filters) ? body.filters : [];
  try {
    switch (body.action) {
      case "insert":
        await repo.insert(table, list(body.values));
        break;
      case "upsert":
        await repo.upsert(table, list(body.values));
        break;
      case "update":
        await repo.update(table, (body.values ?? {}) as Record<string, unknown>, filters);
        break;
      case "delete":
        await repo.remove(table, filters);
        break;
      default:
        return Response.json({ error: "Unknown action" }, { status: 400 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
