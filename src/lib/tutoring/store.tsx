"use client";

/**
 * Tutoring store — students, assignments, sessions. Live mode reads and writes
 * the Operations Database Sheet through /api/db; demo mode keeps them in
 * localStorage (empty to start). Writes are optimistic, like the other stores.
 */

import * as React from "react";

import type { Assignment, Session, Student } from "./types";
import { DEMO_MODE } from "@/lib/demo-mode";
import { createSheetClient } from "@/lib/sheets/client";

const STORAGE_KEY = "studywiser_tutoring_v1";

interface TutoringData {
  students: Student[];
  assignments: Assignment[];
  sessions: Session[];
}
const EMPTY: TutoringData = { students: [], assignments: [], sessions: [] };

export type NewAssignment = Partial<Omit<Assignment, "id">>;
export type NewStudent = Partial<Omit<Student, "id">>;

interface TutoringContextValue extends TutoringData {
  ready: boolean;
  reload: () => Promise<void>;
  createStudent: (input: NewStudent) => string;
  updateStudent: (id: string, patch: Partial<Student>) => void;
  createAssignment: (input: NewAssignment) => string;
  updateAssignment: (id: string, patch: Partial<Assignment>) => void;
  updateSession: (id: string, patch: Partial<Session>) => void;
  /** The same change on many sessions, written to the Sheet one row at a time. */
  updateSessions: (ids: string[], patch: Partial<Session>) => void;
}

const TutoringContext = React.createContext<TutoringContextValue | null>(null);

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}
function withoutId<T extends { id?: string }>(patch: T): Partial<T> {
  const rest = { ...patch };
  delete rest.id;
  return rest;
}

export function TutoringProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = React.useState<TutoringData>(EMPTY);
  const [ready, setReady] = React.useState(false);
  const db = React.useMemo(() => (DEMO_MODE ? null : createSheetClient()), []);

  const reload = React.useCallback(async () => {
    if (!db) return;
    const [st, as, se] = await Promise.all([
      db.from("students").select("*"),
      db.from("assignments").select("*"),
      db.from("sessions").select("*").order("session_date", { ascending: false }).order("start_time", { ascending: false }),
    ]);
    for (const r of [st, as, se]) if (r.error) console.error("[tutoring] load", r.error.message);
    setData({
      students: (st.data ?? []) as Student[],
      assignments: (as.data ?? []) as Assignment[],
      sessions: (se.data ?? []) as Session[],
    });
  }, [db]);

  React.useEffect(() => {
    if (DEMO_MODE) {
      let loaded: TutoringData | null = null;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) loaded = JSON.parse(raw) as TutoringData;
      } catch {
        loaded = null;
      }
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setData(loaded ?? EMPTY);
      setReady(true);
    } else {
      reload().finally(() => setReady(true));
    }
  }, [reload]);

  React.useEffect(() => {
    if (DEMO_MODE && ready) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {
        // ignore
      }
    }
  }, [data, ready]);

  const value = React.useMemo<TutoringContextValue>(() => {
    function fire(run: () => Promise<void>) {
      if (!db) return;
      run().catch((err) => {
        console.error("[tutoring] write failed, reloading", err);
        void reload();
      });
    }
    async function ok(p: PromiseLike<{ error: { message: string } | null }>) {
      const { error } = await p;
      if (error) throw new Error(error.message);
    }

    return {
      ...data,
      ready,
      reload,
      createStudent(input) {
        const id = newId();
        const s: Student = { status: "active", ...input, id };
        setData((d) => ({ ...d, students: [s, ...d.students] }));
        // Reload afterwards so the row shows its Sheet id (STU-…).
        fire(async () => {
          await ok(db!.from("students").insert(s));
          await reload();
        });
        return id;
      },
      updateStudent(id, patch) {
        setData((d) => ({
          ...d,
          students: d.students.map((s) => (s.id === id ? { ...s, ...patch, id } : s)),
        }));
        fire(() => ok(db!.from("students").update(withoutId(patch)).eq("id", id)));
      },
      createAssignment(input) {
        const id = newId();
        const a: Assignment = { status: "pending", ...input, id };
        setData((d) => ({ ...d, assignments: [a, ...d.assignments] }));
        // Reload afterwards so the row shows its Sheet id (ASG-…).
        fire(async () => {
          await ok(db!.from("assignments").insert(a));
          await reload();
        });
        return id;
      },
      updateAssignment(id, patch) {
        setData((d) => ({
          ...d,
          assignments: d.assignments.map((a) => (a.id === id ? { ...a, ...patch, id } : a)),
        }));
        fire(() => ok(db!.from("assignments").update(withoutId(patch)).eq("id", id)));
      },
      updateSession(id, patch) {
        setData((d) => ({
          ...d,
          sessions: d.sessions.map((s) => (s.id === id ? { ...s, ...patch, id } : s)),
        }));
        fire(() => ok(db!.from("sessions").update(withoutId(patch)).eq("id", id)));
      },
      updateSessions(ids, patch) {
        const set = new Set(ids);
        setData((d) => ({
          ...d,
          sessions: d.sessions.map((s) => (set.has(s.id) ? { ...s, ...patch, id: s.id } : s)),
        }));
        fire(async () => {
          for (const id of ids) await ok(db!.from("sessions").update(withoutId(patch)).eq("id", id));
        });
      },
    };
  }, [data, ready, db, reload]);

  return <TutoringContext.Provider value={value}>{children}</TutoringContext.Provider>;
}

export function useTutoring(): TutoringContextValue {
  const ctx = React.useContext(TutoringContext);
  if (!ctx) throw new Error("useTutoring must be used inside <TutoringProvider>");
  return ctx;
}
