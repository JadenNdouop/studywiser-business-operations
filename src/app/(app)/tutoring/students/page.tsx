"use client";

import * as React from "react";
import { Plus } from "lucide-react";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/states/loading-state";
import { StatusBadge } from "@/components/status-badge";
import { SelectField, TextField, readForm } from "@/components/tutoring/fields";
import { useNames } from "@/components/tutoring/lookups";
import { Button } from "@/components/ui/button";
import { useTutoring } from "@/lib/tutoring/store";
import { STUDENT_STATUSES, type Student } from "@/lib/tutoring/types";

const fullName = (s: Student) => [s.first_name, s.last_name].filter(Boolean).join(" ") || s.id;

export default function StudentsPage() {
  const { ready, students, createStudent, updateStudent } = useTutoring();
  const names = useNames();
  const [editing, setEditing] = React.useState<Student | "new" | null>(null);
  const current = editing === "new" ? undefined : (editing ?? undefined);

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
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> New student
          </Button>
        }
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
          title={current ? `Edit ${fullName(current)}` : "New student"}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          onSubmit={(fd) => {
            const patch = readForm(fd, ["sessions_per_week"]) as Partial<Student>;
            if (current) updateStudent(current.id, patch);
            else createStudent(patch);
            setEditing(null);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <TextField name="first_name" label="First name" defaultValue={current?.first_name} />
            <TextField name="last_name" label="Last name" defaultValue={current?.last_name} />
            <TextField name="grade" label="Grade" defaultValue={current?.grade} />
            <TextField name="subjects" label="Subjects" defaultValue={current?.subjects} />
            <SelectField name="parent_id" label="Parent" allowEmpty defaultValue={current?.parent_id} options={names.parentOptions} />
            <SelectField name="tutor_id" label="Tutor" allowEmpty defaultValue={current?.tutor_id} options={names.tutorOptions} />
            <SelectField name="status" label="Status" defaultValue={current?.status ?? "active"} options={STUDENT_STATUSES} />
            <TextField name="sessions_per_week" label="Sessions / week" type="number" step="0.5" defaultValue={current?.sessions_per_week} />
          </div>
          <TextField name="notes" label="Notes" defaultValue={current?.notes} />
        </FormDialog>
      )}
    </div>
  );
}
