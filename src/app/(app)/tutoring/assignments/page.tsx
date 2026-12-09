"use client";

import * as React from "react";
import { Plus } from "lucide-react";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/states/loading-state";
import { StatusBadge } from "@/components/status-badge";
import { SelectField, TextField, money, readForm } from "@/components/tutoring/fields";
import { useNames } from "@/components/tutoring/lookups";
import { Button } from "@/components/ui/button";
import { useTutoring } from "@/lib/tutoring/store";
import {
  ASSIGNMENT_STATUSES,
  BILLING_TYPES,
  FORMATS,
  SERVICE_TYPES,
  type Assignment,
} from "@/lib/tutoring/types";

const NUMERIC = ["client_hourly_rate", "tutor_hourly_rate", "sessions_per_week"];

export default function AssignmentsPage() {
  const { ready, assignments, createAssignment, updateAssignment } = useTutoring();
  const names = useNames();
  const [editing, setEditing] = React.useState<Assignment | "new" | null>(null);
  const current = editing === "new" ? undefined : (editing ?? undefined);

  const columns: DataTableColumn<Assignment>[] = [
    {
      id: "name",
      header: "Assignment",
      accessor: (a) => a.name ?? a.id,
      sortable: true,
      cell: (a) => (
        <div>
          <div className="font-medium">{a.name || "(unnamed)"}</div>
          <div className="text-xs text-muted-foreground">{a.id}</div>
        </div>
      ),
    },
    { id: "parent", header: "Parent", accessor: (a) => names.parent(a.parent_id), sortable: true },
    { id: "tutor", header: "Tutor", accessor: (a) => names.tutor(a.tutor_id), sortable: true },
    {
      id: "student",
      header: "Student",
      // A group has no single student: say so instead of showing a dash.
      accessor: (a) => (/group/i.test(a.billing_type ?? "") ? "Group" : names.student(a.primary_student_id)),
      cell: (a) =>
        /group/i.test(a.billing_type ?? "") ? (
          <span className="text-muted-foreground">Group</span>
        ) : (
          names.student(a.primary_student_id)
        ),
    },
    {
      id: "rates",
      header: "Family / Tutor rate",
      accessor: (a) => a.client_hourly_rate ?? 0,
      cell: (a) => `${money(a.client_hourly_rate)} / ${money(a.tutor_hourly_rate)}`,
    },
    {
      id: "status",
      header: "Status",
      accessor: (a) => a.status,
      sortable: true,
      cell: (a) => <StatusBadge status={a.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assignments"
        description="A tutor matched with a family, and the hourly rates billed and paid for their sessions."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> New assignment
          </Button>
        }
      />
      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={assignments}
          rowKey={(a) => a.id}
          filters={[
            { id: "status", label: "Status", value: (a) => a.status, defaultValue: "active" },
            { id: "tutor", label: "Tutor", value: (a) => names.tutor(a.tutor_id) },
            { id: "billing", label: "Billing", value: (a) => a.billing_type },
          ]}
          onRowClick={setEditing}
          searchPlaceholder="Search assignments…"
          emptyTitle="No assignments yet"
          emptyDescription="Create one when a tutor is matched with a family."
        />
      )}
      {editing && (
        <FormDialog
          title={current ? `Edit ${current.name || current.id}` : "New assignment"}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          onSubmit={(fd) => {
            const patch = readForm(fd, NUMERIC) as Partial<Assignment>;
            if (current) updateAssignment(current.id, patch);
            else createAssignment(patch);
            setEditing(null);
          }}
        >
          <TextField name="name" label="Name" defaultValue={current?.name} />
          <div className="grid grid-cols-2 gap-3">
            <SelectField name="parent_id" label="Parent" allowEmpty defaultValue={current?.parent_id} options={names.parentOptions} />
            <SelectField name="tutor_id" label="Tutor" allowEmpty defaultValue={current?.tutor_id} options={names.tutorOptions} />
            <SelectField name="primary_student_id" label="Student" allowEmpty defaultValue={current?.primary_student_id} options={names.studentOptions} />
            <SelectField name="status" label="Status" defaultValue={current?.status ?? "active"} options={ASSIGNMENT_STATUSES} />
            <SelectField name="service_type" label="Service" defaultValue={current?.service_type ?? "Standard Tutoring"} options={SERVICE_TYPES.map((s) => [s, s])} />
            <SelectField name="format" label="Format" allowEmpty defaultValue={current?.format} options={FORMATS.map((s) => [s, s])} />
            <SelectField name="billing_type" label="Billing" defaultValue={current?.billing_type ?? "Individual"} options={BILLING_TYPES.map((s) => [s, s])} />
            <TextField name="sessions_per_week" label="Sessions / week" type="number" step="0.5" defaultValue={current?.sessions_per_week} />
            <TextField name="client_hourly_rate" label="Family rate ($/hr)" type="number" step="0.01" defaultValue={current?.client_hourly_rate ?? 35} />
            <TextField name="tutor_hourly_rate" label="Tutor rate ($/hr)" type="number" step="0.01" defaultValue={current?.tutor_hourly_rate ?? 20} />
            <TextField name="start_date" label="Start date" type="date" defaultValue={current?.start_date} />
            <TextField name="end_date" label="End date" type="date" defaultValue={current?.end_date} />
          </div>
          <TextField name="schedule" label="Schedule" defaultValue={current?.schedule} />
          <TextField name="notes" label="Notes" defaultValue={current?.notes} />
        </FormDialog>
      )}
    </div>
  );
}
