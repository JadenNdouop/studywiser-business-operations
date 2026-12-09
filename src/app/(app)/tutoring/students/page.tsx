"use client";

import * as React from "react";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/states/loading-state";
import { StatusBadge } from "@/components/status-badge";
import { SelectField, TextField, readForm } from "@/components/tutoring/fields";
import { useNames } from "@/components/tutoring/lookups";
import { useTutoring } from "@/lib/tutoring/store";
import { STUDENT_STATUSES, type Student } from "@/lib/tutoring/types";

const fullName = (s: Student) => [s.first_name, s.last_name].filter(Boolean).join(" ") || s.id;

export default function StudentsPage() {
  const { ready, students, updateStudent } = useTutoring();
  const names = useNames();
  const [editing, setEditing] = React.useState<Student | null>(null);

  const columns: DataTableColumn<Student>[] = [
    {
      id: "name",
      header: "Student",
      accessor: fullName,
      sortable: true,
      cell: (s) => (
        <div>
          <div className="font-medium">{fullName(s)}</div>
          <div className="text-xs text-muted-foreground">{s.id}</div>
        </div>
      ),
    },
    { id: "grade", header: "Grade", accessor: (s) => s.grade ?? "", sortable: true },
    { id: "subjects", header: "Subjects", accessor: (s) => s.subjects ?? "" },
    { id: "parent", header: "Parent", accessor: (s) => names.parent(s.parent_id) },
    { id: "tutor", header: "Tutor", accessor: (s) => names.tutor(s.tutor_id) },
    {
      id: "status",
      header: "Status",
      accessor: (s) => s.status,
      sortable: true,
      cell: (s) => <StatusBadge status={s.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Students"
        description="From the Students tab of the Operations Database. Click a student to edit."
      />
      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={students}
          rowKey={(s) => s.id}
          filters={[
            { id: "status", label: "Status", value: (s) => s.status, defaultValue: "active" },
            { id: "tutor", label: "Tutor", value: (s) => (s.tutor_id ? names.tutor(s.tutor_id) : "No tutor") },
            { id: "family", label: "Family", value: (s) => names.parent(s.parent_id) },
          ]}
          onRowClick={setEditing}
          searchPlaceholder="Search students…"
          emptyTitle="No students yet"
          emptyDescription="Students appear here once they're added to the Students tab."
        />
      )}
      {editing && (
        <FormDialog
          title={`Edit ${fullName(editing)}`}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          onSubmit={(fd) => {
            updateStudent(editing.id, readForm(fd, ["sessions_per_week"]) as Partial<Student>);
            setEditing(null);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <TextField name="first_name" label="First name" defaultValue={editing.first_name} />
            <TextField name="last_name" label="Last name" defaultValue={editing.last_name} />
            <TextField name="grade" label="Grade" defaultValue={editing.grade} />
            <TextField name="subjects" label="Subjects" defaultValue={editing.subjects} />
            <SelectField name="parent_id" label="Parent" allowEmpty defaultValue={editing.parent_id} options={names.parentOptions} />
            <SelectField name="tutor_id" label="Tutor" allowEmpty defaultValue={editing.tutor_id} options={names.tutorOptions} />
            <SelectField name="status" label="Status" defaultValue={editing.status} options={STUDENT_STATUSES} />
            <TextField name="sessions_per_week" label="Sessions / week" type="number" step="0.5" defaultValue={editing.sessions_per_week} />
          </div>
          <TextField name="notes" label="Notes" defaultValue={editing.notes} />
        </FormDialog>
      )}
    </div>
  );
}
