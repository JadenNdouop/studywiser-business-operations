"use client";

import * as React from "react";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/states/loading-state";
import { StatusBadge } from "@/components/status-badge";
import { SelectField, TextField, money, readForm } from "@/components/tutoring/fields";
import { useNames } from "@/components/tutoring/lookups";
import { useTutoring } from "@/lib/tutoring/store";
import {
  ATTENDANCE_STATUSES,
  BILLING_STATUSES,
  REVIEW_STATUSES,
  type Session,
} from "@/lib/tutoring/types";
import { formatDate } from "@/lib/utils";

export default function SessionsPage() {
  const { ready, sessions, updateSession } = useTutoring();
  const names = useNames();
  const [editing, setEditing] = React.useState<Session | null>(null);

  const columns: DataTableColumn<Session>[] = [
    {
      id: "date",
      header: "Date",
      accessor: (s) => s.session_date ?? "",
      sortable: true,
      cell: (s) => (
        <div>
          <div className="font-medium">{formatDate(s.session_date)}</div>
          <div className="text-xs text-muted-foreground">
            {[s.start_time, s.end_time].filter(Boolean).join("–")}
          </div>
        </div>
      ),
    },
    { id: "tutor", header: "Tutor", accessor: (s) => names.tutor(s.tutor_id), sortable: true },
    { id: "parent", header: "Family", accessor: (s) => names.parent(s.parent_id), sortable: true },
    { id: "assignment", header: "Assignment", accessor: (s) => (s.assignment_id ? names.assignment(s.assignment_id) : "Not linked") },
    { id: "minutes", header: "Min", accessor: (s) => s.actual_minutes ?? "", align: "right" },
    {
      id: "attendance",
      header: "Attendance",
      accessor: (s) => s.attendance_status ?? "",
      sortable: true,
      cell: (s) => (s.attendance_status ? <StatusBadge status={s.attendance_status} /> : "—"),
    },
    {
      id: "money",
      header: "Charge / Pay",
      accessor: (s) => s.client_charge ?? 0,
      cell: (s) =>
        s.client_charge == null && s.tutor_compensation == null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className="tabular-nums">{`${money(s.client_charge)} / ${money(s.tutor_compensation)}`}</span>
        ),
    },
    {
      id: "billing",
      header: "Billing",
      accessor: (s) => s.billing_status ?? "",
      cell: (s) => (s.billing_status ? <StatusBadge status={s.billing_status} /> : "—"),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sessions"
        description="Every logged session from the Sessions tab. Click one to fix its attendance, link it to an assignment, or review it."
      />
      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={sessions}
          rowKey={(s) => s.id}
          onRowClick={setEditing}
          searchPlaceholder="Search sessions…"
          filters={[
            { id: "review", label: "Review", value: (s) => s.review_status },
            { id: "attendance", label: "Attendance", value: (s) => s.attendance_status },
            { id: "billing", label: "Billing", value: (s) => s.billing_status },
            { id: "tutor", label: "Tutor", value: (s) => names.tutor(s.tutor_id) },
            {
              id: "linked",
              label: "Assignment",
              value: (s) => (s.assignment_id ? "linked" : "not_linked"),
              options: [
                ["linked", "Linked"],
                ["not_linked", "Not linked"],
              ],
            },
          ]}
          emptyTitle="No sessions"
          emptyDescription="Sessions arrive from the tutors' session log form."
        />
      )}
      {editing && (
        <FormDialog
          title={`Session ${editing.session_date ?? ""} · ${names.tutor(editing.tutor_id)}`}
          description={editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          onSubmit={(fd) => {
            updateSession(editing.id, readForm(fd, ["actual_minutes"]) as Partial<Session>);
            setEditing(null);
          }}
        >
          <SelectField
            name="assignment_id"
            label="Assignment"
            allowEmpty
            defaultValue={editing.assignment_id}
            options={names.assignmentOptions}
          />
          <div className="grid grid-cols-2 gap-3">
            <SelectField name="attendance_status" label="Attendance" allowEmpty defaultValue={editing.attendance_status} options={ATTENDANCE_STATUSES} />
            <TextField name="actual_minutes" label="Minutes" type="number" defaultValue={editing.actual_minutes} />
            <SelectField name="review_status" label="Review" allowEmpty defaultValue={editing.review_status} options={REVIEW_STATUSES} />
            <SelectField name="billing_status" label="Billing" allowEmpty defaultValue={editing.billing_status} options={BILLING_STATUSES} />
          </div>
          {editing.session_notes && (
            <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">{editing.session_notes}</p>
          )}
          <TextField name="notes" label="Office notes" defaultValue={editing.notes} />
        </FormDialog>
      )}
    </div>
  );
}
