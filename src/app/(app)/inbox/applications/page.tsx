"use client";

import * as React from "react";

import { Trash2 } from "lucide-react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { FormDialog } from "@/components/form-dialog";
import { Detail, FilterChips, shortDate, when } from "@/components/office/detail";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/states/loading-state";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/tutoring/fields";
import { useOffice } from "@/lib/office/store";
import { APPLICATION_STATUSES, fullName, type Application } from "@/lib/office/types";

type View = "active" | "finished" | "all";
const DONE = new Set(["approved", "rejected", "withdrawn"]);

export default function ApplicationsPage() {
  const { ready, applications, updateApplication, deleteApplication } = useOffice();
  const [view, setView] = React.useState<View>("active");
  const [editing, setEditing] = React.useState<Application | null>(null);
  const [deleting, setDeleting] = React.useState<Application | null>(null);
  const active = applications.filter((a) => !DONE.has(a.status));
  const finished = applications.filter((a) => DONE.has(a.status));
  const shown = view === "active" ? active : view === "finished" ? finished : applications;

  const columns: DataTableColumn<Application>[] = [
    {
      id: "name",
      header: "Applicant",
      accessor: (a) => fullName(a),
      sortable: true,
      cell: (a) => (
        <div>
          <div className="font-medium">{fullName(a)}</div>
          <div className="text-xs text-muted-foreground">{a.email}</div>
        </div>
      ),
    },
    { id: "subjects", header: "Subjects", accessor: (a) => a.subjects ?? "", cell: (a) => <span className="line-clamp-1 max-w-xs text-muted-foreground">{a.subjects || "—"}</span> },
    { id: "format", header: "Format", accessor: (a) => a.format ?? "" },
    { id: "submitted", header: "Applied", accessor: (a) => a.submitted_at ?? "", sortable: true, cell: (a) => <span className="whitespace-nowrap">{shortDate(a.submitted_at)}</span> },
    { id: "status", header: "Status", accessor: (a) => a.status, sortable: true, cell: (a) => <StatusBadge status={a.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tutor Applications"
        description="Applications from the website's Become a Tutor form. Once approved, rejected or withdrawn they move out of the way."
      />
      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={shown}
          rowKey={(a) => a.id}
          filters={[{ id: "format", label: "Format", value: (a) => a.format }]}
          onRowClick={setEditing}
          searchPlaceholder="Search applicants…"
          toolbar={
            <FilterChips<View>
              value={view}
              onChange={setView}
              options={[
                ["active", "In progress", active.length],
                ["finished", "Approved, rejected or withdrawn", finished.length],
                ["all", "All", applications.length],
              ]}
            />
          }
          emptyTitle="No applications"
          emptyDescription="New applications arrive from the website form."
        />
      )}
      {editing && (
        <FormDialog
          title={fullName(editing)}
          description={editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          onSubmit={(fd) => {
            const status = String(fd.get("status") || editing.status);
            updateApplication(editing.id, {
              status,
              notes: String(fd.get("notes") ?? ""),
              ...(status !== editing.status && !editing.reviewed_at ? { reviewed_at: new Date().toISOString() } : {}),
            });
            setEditing(null);
          }}
          contentClassName="sm:max-w-2xl"
          footerStart={
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleting(editing)}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          }
        >
          <dl className="max-h-[45vh] divide-y overflow-y-auto rounded-lg border px-3">
            <Detail label="Applied">{when(editing.submitted_at)}</Detail>
            <Detail label="Contact">{[editing.email, editing.phone].filter(Boolean).join(" · ")}</Detail>
            <Detail label="Zip">{editing.zip}</Detail>
            <Detail label="Education">{editing.education}</Detail>
            <Detail label="Grades">{editing.grades}</Detail>
            <Detail label="Subjects">{editing.subjects}</Detail>
            <Detail label="Format / days">{[editing.format, editing.days].filter(Boolean).join(" · ")}</Detail>
            <Detail label="Experience">{editing.experience}</Detail>
            <Detail label="Qualifications">{editing.qualifications}</Detail>
            <Detail label="Their story">{editing.story}</Detail>
            <Detail label="Invite sent">{editing.interview_invite_sent_at ? when(editing.interview_invite_sent_at) : undefined}</Detail>
            <Detail label="Tutor record">{editing.converted_tutor_id}</Detail>
          </dl>
          <SelectField name="status" label="Status" defaultValue={editing.status} options={APPLICATION_STATUSES} />
          <p className="-mt-1 text-xs text-muted-foreground">
            “Invite to Interview” sends the booking email once the invite workflow is switched on.
          </p>
          <TextField name="notes" label="Notes" defaultValue={editing.notes} />
        </FormDialog>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this application?"
        description={
          deleting
            ? `${fullName(deleting)}'s application (${deleting.id}) will be removed from the Applications tab. This can't be undone.` +
              (deleting.converted_tutor_id ? ` Their Tutors row (${deleting.converted_tutor_id}) is not deleted.` : "")
            : undefined
        }
        confirmLabel="Delete application"
        onConfirm={() => {
          if (deleting) deleteApplication(deleting.id);
          setDeleting(null);
          setEditing(null);
        }}
      />
    </div>
  );
}
