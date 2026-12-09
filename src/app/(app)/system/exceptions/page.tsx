"use client";

import * as React from "react";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { FormDialog } from "@/components/form-dialog";
import { Detail, FilterChips, shortDate, when } from "@/components/office/detail";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/states/loading-state";
import { StatusBadge } from "@/components/status-badge";
import { SelectField, TextField } from "@/components/tutoring/fields";
import { useOffice } from "@/lib/office/store";
import { EXCEPTION_STATUSES, OPEN_EXCEPTION, type OpsException } from "@/lib/office/types";

type View = "open" | "all";

export default function ExceptionsPage() {
  const { ready, exceptions, updateException } = useOffice();
  const [view, setView] = React.useState<View>("open");
  const [editing, setEditing] = React.useState<OpsException | null>(null);
  const open = exceptions.filter((e) => OPEN_EXCEPTION.has(e.status));
  const shown = view === "open" ? open : exceptions;

  const columns: DataTableColumn<OpsException>[] = [
    { id: "created", header: "Raised", accessor: (e) => e.created_at ?? "", sortable: true, cell: (e) => <span className="whitespace-nowrap">{shortDate(e.created_at)}</span> },
    {
      id: "what",
      header: "What happened",
      accessor: (e) => `${e.exception_type ?? ""} ${e.description ?? ""}`,
      cell: (e) => (
        <div className="max-w-xl">
          <div className="font-medium">{e.exception_type || "Other"}</div>
          <div className="line-clamp-2 text-xs text-muted-foreground">{e.description}</div>
        </div>
      ),
    },
    { id: "source", header: "From", accessor: (e) => e.source ?? "", sortable: true, cell: (e) => <span className="text-muted-foreground">{e.source || "—"}</span> },
    { id: "severity", header: "Severity", accessor: (e) => e.severity, sortable: true, cell: (e) => <StatusBadge status={e.severity} /> },
    { id: "status", header: "Status", accessor: (e) => e.status, sortable: true, cell: (e) => <StatusBadge status={e.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exceptions"
        description="Records the automations couldn't place on their own: unmatched students, missing rates, payment mismatches. Fix the record in the Sheet, then resolve it here."
      />
      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={shown}
          rowKey={(e) => e.id}
          filters={[
            { id: "severity", label: "Severity", value: (e) => e.severity },
            { id: "type", label: "Type", value: (e) => e.exception_type },
            { id: "source", label: "From", value: (e) => e.source },
          ]}
          onRowClick={setEditing}
          searchPlaceholder="Search exceptions…"
          toolbar={
            <FilterChips<View>
              value={view}
              onChange={setView}
              options={[
                ["open", "Open", open.length],
                ["all", "All", exceptions.length],
              ]}
            />
          }
          emptyTitle={view === "open" ? "Nothing open" : "No exceptions"}
          emptyDescription="When an automation can't match something, it lands here."
        />
      )}
      {editing && (
        <FormDialog
          title={editing.exception_type || "Exception"}
          description={editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          submitLabel="Save"
          onSubmit={(fd) => {
            const status = String(fd.get("status") || editing.status);
            const resolution = String(fd.get("resolution") ?? "");
            const closing = !OPEN_EXCEPTION.has(status) && OPEN_EXCEPTION.has(editing.status);
            updateException(editing.id, {
              status,
              resolution,
              ...(closing ? { resolved_at: new Date().toISOString() } : {}),
            });
            setEditing(null);
          }}
        >
          <dl className="divide-y rounded-lg border px-3">
            <Detail label="Raised">{when(editing.created_at)}</Detail>
            <Detail label="From">{editing.source}</Detail>
            <Detail label="Record">{[editing.related_table, editing.related_record_id].filter(Boolean).join(" · ")}</Detail>
            <Detail label="Details">{editing.description}</Detail>
            <Detail label="Resolved">{editing.resolved_at ? when(editing.resolved_at) : undefined}</Detail>
          </dl>
          <SelectField name="status" label="Status" defaultValue={editing.status} options={EXCEPTION_STATUSES} />
          <TextField name="resolution" label="What was done" defaultValue={editing.resolution} />
        </FormDialog>
      )}
    </div>
  );
}
