/**
 * Value conversion between the dashboard's shapes and the Sheet's cells.
 * Pure functions, so they are unit-tested without Google.
 */

import type { Cell } from "./google";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The dashboard makes new ids with crypto.randomUUID(); the Sheet uses
 * prefixed ids (PAR-0004, REG-<gmail id>). A uuid is turned into
 * PREFIX-XXXXXXXXXX the same way every time, so a record and everything that
 * points at it (client_id, invoice_id…) land on the same Sheet id without the
 * browser having to wait for the server. Existing Sheet ids pass through.
 */
export function toSheetId(prefix: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const s = String(value);
  if (UUID.test(s)) return `${prefix}-${s.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
  return s;
}

// Sheets date serials count days from 1899-12-30.
const EPOCH = Date.UTC(1899, 11, 30);
const DAY = 86_400_000;

export function serialToIsoDate(n: number): string {
  return new Date(EPOCH + Math.round(n * DAY)).toISOString().slice(0, 10);
}
export function serialToIsoDateTime(n: number): string {
  return new Date(EPOCH + Math.round(n * DAY)).toISOString();
}
export function isoDateToSerial(s: string): number | string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return s;
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - EPOCH) / DAY);
}

/** Any cell → YYYY-MM-DD (or undefined). */
export function readDate(v: Cell | undefined): string | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  if (typeof v === "number") return serialToIsoDate(v);
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10);
}

/** Any cell → ISO timestamp (or undefined). */
export function readDateTime(v: Cell | undefined): string | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  if (typeof v === "number") return serialToIsoDateTime(v);
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T00:00:00.000Z`;
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toISOString();
}

export function readNum(v: Cell | undefined): number | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  if (typeof v === "number") return v;
  const n = Number(String(v).replace(/[$,\s]/g, ""));
  return isNaN(n) ? undefined : n;
}

export function readText(v: Cell | undefined): string | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  return String(v);
}

/** "Partially Paid" → "partially_paid". */
export function snake(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

/** "partially_paid" → "Partially Paid". */
export function title(value: string): string {
  return value
    .split("_")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/** Split "Jane Q Doe" into first ("Jane Q") and last ("Doe"). */
export function splitName(full: string | undefined): { first: string; last: string } {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { first: parts[0] ?? "", last: "" };
  return { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] };
}

export function joinName(first: Cell | undefined, last: Cell | undefined): string {
  return [first, last]
    .map((p) => (p === null || p === undefined ? "" : String(p).trim()))
    .filter(Boolean)
    .join(" ");
}
