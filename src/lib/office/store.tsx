"use client";

/**
 * Office store — tutor applications, contact messages, exceptions, the
 * automation log and the Sheet's Settings tab. Live mode only (demo mode has
 * none of these). Status changes are optimistic, like the other stores.
 */

import * as React from "react";

import type { Application, AutomationLogEntry, ContactMessage, OpsException, SheetSetting } from "./types";
import { DEMO_MODE } from "@/lib/demo-mode";
import { createSheetClient } from "@/lib/sheets/client";

interface OfficeData {
  applications: Application[];
  contacts: ContactMessage[];
  exceptions: OpsException[];
  automationLog: AutomationLogEntry[];
  settings: SheetSetting[];
}
const EMPTY: OfficeData = { applications: [], contacts: [], exceptions: [], automationLog: [], settings: [] };

interface OfficeContextValue extends OfficeData {
  ready: boolean;
  reload: () => Promise<void>;
  updateApplication: (id: string, patch: Partial<Application>) => void;
  deleteApplication: (id: string) => void;
  updateContact: (id: string, patch: Partial<ContactMessage>) => void;
  updateException: (id: string, patch: Partial<OpsException>) => void;
}

const OfficeContext = React.createContext<OfficeContextValue | null>(null);

const byNewest = <T,>(key: keyof T) => (a: T, b: T) => String(b[key] ?? "").localeCompare(String(a[key] ?? ""));

export function OfficeProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = React.useState<OfficeData>(EMPTY);
  const [ready, setReady] = React.useState(DEMO_MODE);
  const db = React.useMemo(() => (DEMO_MODE ? null : createSheetClient()), []);

  const reload = React.useCallback(async () => {
    if (!db) return;
    const [ap, co, ex, lo, se] = await Promise.all([
      db.from("applications").select("*"),
      db.from("contacts").select("*"),
      db.from("exceptions").select("*"),
      db.from("automation_log").select("*"),
      db.from("sheet_settings").select("*"),
    ]);
    for (const r of [ap, co, ex, lo, se]) if (r.error) console.error("[office] load", r.error.message);
    setData({
      applications: ((ap.data ?? []) as Application[]).sort(byNewest("submitted_at")),
      contacts: ((co.data ?? []) as ContactMessage[]).sort(byNewest("submitted_at")),
      exceptions: ((ex.data ?? []) as OpsException[]).sort(byNewest("created_at")),
      automationLog: ((lo.data ?? []) as AutomationLogEntry[]).sort(byNewest("event_at")),
      settings: (se.data ?? []) as SheetSetting[],
    });
  }, [db]);

  React.useEffect(() => {
    if (DEMO_MODE) return;
    // Same load-on-mount pattern as the other stores.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload().finally(() => setReady(true));
  }, [reload]);

  const value = React.useMemo<OfficeContextValue>(() => {
    function patchIn<K extends "applications" | "contacts" | "exceptions">(
      key: K,
      table: string,
      id: string,
      patch: Record<string, unknown>,
    ) {
      setData((d) => ({
        ...d,
        [key]: (d[key] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...patch, id } : r)),
      }));
      if (!db) return;
      const rest = { ...patch };
      delete rest.id;
      Promise.resolve(db.from(table).update(rest).eq("id", id))
        .then(({ error }) => {
          if (error) throw new Error(error.message);
        })
        .catch((err) => {
          console.error("[office] write failed, reloading", err);
          void reload();
        });
    }
    return {
      ...data,
      ready,
      reload,
      updateApplication: (id, patch) => patchIn("applications", "applications", id, patch),
      deleteApplication: (id) => {
        setData((d) => ({ ...d, applications: d.applications.filter((a) => a.id !== id) }));
        if (!db) return;
        Promise.resolve(db.from("applications").delete().eq("id", id))
          .then(({ error }) => {
            if (error) throw new Error(error.message);
          })
          .catch((err) => {
            console.error("[office] delete failed, reloading", err);
            void reload();
          });
      },
      updateContact: (id, patch) => patchIn("contacts", "contacts", id, patch),
      updateException: (id, patch) => patchIn("exceptions", "exceptions", id, patch),
    };
  }, [data, ready, db, reload]);

  return <OfficeContext.Provider value={value}>{children}</OfficeContext.Provider>;
}

export function useOffice(): OfficeContextValue {
  const ctx = React.useContext(OfficeContext);
  if (!ctx) throw new Error("useOffice must be used inside <OfficeProvider>");
  return ctx;
}
