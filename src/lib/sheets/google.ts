/**
 * Minimal Google Sheets REST client for the server (route handlers only).
 *
 * Auth is a Google Cloud service account: we sign a JWT with its private key
 * (node:crypto, RS256) and trade it for an access token. No googleapis
 * dependency. The Sheet must be shared with the service account's email.
 *
 * Env (server-only, never NEXT_PUBLIC_):
 *   GOOGLE_SERVICE_ACCOUNT_EMAIL
 *   GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY   (PEM; literal "\n" sequences are OK)
 *   OPS_SHEET_ID                         (the Operations Database spreadsheet)
 */

import { createSign } from "node:crypto";

const SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const API = "https://sheets.googleapis.com/v4/spreadsheets";

export class SheetsConfigError extends Error {}

function config() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const sheetId = process.env.OPS_SHEET_ID;
  if (!email || !key || !sheetId) {
    throw new SheetsConfigError(
      "Google Sheets is not configured (GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY, OPS_SHEET_ID).",
    );
  }
  return { email, key, sheetId };
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

let cachedToken: { token: string; exp: number } | null = null;

async function accessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;
  const { email, key } = config();
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: email,
      scope: SCOPE,
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const jwt = `${header}.${claims}.${b64url(signer.sign(key))}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  if (!res.ok) throw new Error(`Google token request failed (${res.status})`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { token: json.access_token, exp: now + json.expires_in };
  return json.access_token;
}

/** Waits before retrying a request Google refused for quota (429) or a brief outage (503). */
const RETRY_DELAYS_MS = [1_000, 4_000, 10_000];

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const { sheetId } = config();
  let res: Response;
  for (let attempt = 0; ; attempt++) {
    res = await fetch(`${API}/${sheetId}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${await accessToken()}`,
        "content-type": "application/json",
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
    // A 429 was refused outright, so any request is safe to resend. A 503 on a
    // write might have landed anyway, so only reads retry on it.
    const isRead = !init?.method || init.method === "GET";
    const retryable = res.status === 429 || (res.status === 503 && isRead);
    if (!retryable || attempt >= RETRY_DELAYS_MS.length) break;
    await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Sheets API ${res.status}: ${text.slice(0, 300)}`);
  }
  return (await res.json()) as T;
}

function quote(tab: string) {
  return `'${tab.replace(/'/g, "''")}'`;
}

/** Column number (0-based) → A1 letters. */
export function colLetter(n: number): string {
  let s = "";
  n += 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export type Cell = string | number | boolean | null;

/** Whole tab as raw values: dates come back as serial numbers. */
export async function readTab(tab: string): Promise<Cell[][]> {
  const range = encodeURIComponent(quote(tab));
  const json = await call<{ values?: Cell[][] }>(
    `/values/${range}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
  );
  return json.values ?? [];
}

/** Several tabs in one request. */
export async function readTabs(tabs: string[]): Promise<Record<string, Cell[][]>> {
  const qs = tabs.map((t) => `ranges=${encodeURIComponent(quote(t))}`).join("&");
  const json = await call<{ valueRanges: { values?: Cell[][] }[] }>(
    `/values:batchGet?${qs}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
  );
  const out: Record<string, Cell[][]> = {};
  tabs.forEach((t, i) => (out[t] = json.valueRanges[i]?.values ?? []));
  return out;
}

export async function appendRows(tab: string, rows: Cell[][]): Promise<void> {
  if (rows.length === 0) return;
  const range = encodeURIComponent(`${quote(tab)}!A1`);
  await call(
    `/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: rows }) },
  );
}

/** Write individual cells: [{ tab, row (1-based), col (0-based), value }]. */
export async function writeCells(
  cells: { tab: string; row: number; col: number; value: Cell }[],
): Promise<void> {
  if (cells.length === 0) return;
  await call(`/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      valueInputOption: "RAW",
      data: cells.map((c) => ({
        range: `${quote(c.tab)}!${colLetter(c.col)}${c.row}`,
        values: [[c.value ?? ""]],
      })),
    }),
  });
}

/**
 * The last row (1-based) of the native Table on a tab, or 0 if it has none.
 * Rows inside a Table but still empty are filled before appending, so new
 * records don't leave a gap under the header.
 */
export async function tableEndRow(tab: string): Promise<number> {
  const json = await call<{
    sheets: { properties: { title: string }; tables?: { range: { endRowIndex?: number } }[] }[];
  }>(`?fields=sheets(properties.title,tables.range)`);
  const sheet = json.sheets.find((x) => x.properties.title === tab);
  return sheet?.tables?.[0]?.range.endRowIndex ?? 0;
}

/** Write whole rows at given 1-based row numbers. */
export async function writeRows(tab: string, rows: { row: number; values: Cell[] }[]): Promise<void> {
  if (rows.length === 0) return;
  await call(`/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      valueInputOption: "RAW",
      data: rows.map((r) => ({
        range: `${quote(tab)}!A${r.row}:${colLetter(r.values.length - 1)}${r.row}`,
        values: [r.values.map((v) => v ?? "")],
      })),
    }),
  });
}

/** Empty rows' cells without removing the rows (keeps a Table's last row). */
export async function clearRows(tab: string, rows: number[], width: number): Promise<void> {
  if (rows.length === 0) return;
  await writeRows(
    tab,
    rows.map((row) => ({ row, values: Array.from({ length: width }, () => "") })),
  );
}

let sheetIdCache: Record<string, number> | null = null;

async function sheetIds(): Promise<Record<string, number>> {
  if (sheetIdCache) return sheetIdCache;
  const json = await call<{ sheets: { properties: { sheetId: number; title: string } }[] }>(
    `?fields=sheets.properties(sheetId,title)`,
  );
  sheetIdCache = Object.fromEntries(
    json.sheets.map((s) => [s.properties.title, s.properties.sheetId]),
  );
  return sheetIdCache;
}

/** Delete rows (1-based row numbers) from a tab, bottom-up so indexes stay valid. */
export async function deleteRows(tab: string, rows: number[]): Promise<void> {
  if (rows.length === 0) return;
  const id = (await sheetIds())[tab];
  if (id === undefined) throw new Error(`Unknown tab ${tab}`);
  const sorted = [...new Set(rows)].sort((a, b) => b - a);
  await call(`:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: sorted.map((r) => ({
        deleteDimension: {
          range: { sheetId: id, dimension: "ROWS", startIndex: r - 1, endIndex: r },
        },
      })),
    }),
  });
}
