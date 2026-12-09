"use client";

import * as React from "react";

import { useCrm } from "@/lib/crm/store";
import { useTutoring } from "@/lib/tutoring/store";
import { useWorkforce } from "@/lib/workforce/store";

/** id → display name for parents, tutors, students and assignments. */
export function useNames() {
  const { clients } = useCrm();
  const { workers } = useWorkforce();
  const { students, assignments } = useTutoring();
  return React.useMemo(() => {
    const parent = new Map(clients.map((c) => [c.id, c.primary_contact_name || c.family_name]));
    const tutor = new Map(workers.map((w) => [w.id, `${w.first_name} ${w.last_name}`.trim()]));
    const student = new Map(
      students.map((s) => [s.id, [s.first_name, s.last_name].filter(Boolean).join(" ") || s.id]),
    );
    const assignment = new Map(assignments.map((a) => [a.id, a.name || a.id]));
    const get = (m: Map<string, string>) => (id?: string) => (id ? (m.get(id) ?? id) : "—");
    return {
      parent: get(parent),
      tutor: get(tutor),
      student: get(student),
      assignment: get(assignment),
      parentOptions: clients.map((c) => [c.id, c.primary_contact_name || c.family_name] as [string, string]),
      tutorOptions: workers.map((w) => [w.id, `${w.first_name} ${w.last_name}`.trim()] as [string, string]),
      studentOptions: students.map(
        (s) => [s.id, [s.first_name, s.last_name].filter(Boolean).join(" ") || s.id] as [string, string],
      ),
      assignmentOptions: assignments.map((a) => [a.id, a.name || a.id] as [string, string]),
    };
  }, [clients, workers, students, assignments]);
}
