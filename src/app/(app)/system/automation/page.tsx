"use client";

import * as React from "react";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { FormDialog } from "@/components/form-dialog";
import { Detail, FilterChips, when } from "@/components/office/detail";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/states/loading-state";
import { StatusBadge } from "@/components/status-badge";
import { useOffice } from "@/lib/office/store";
import type { AutomationLogEntry } from "@/lib/office/types";

type View = "all" | "problems";

/** The n8n workflows behind the dashboard, so the owner knows what each one does. */
const WORKFLOWS: [string, string][] = [
  ["Website intake", "Registrations, applications and messages from the website forms"],
  ["Session log processing", "Tutor session logs → Sessions (every 10 minutes)"],
  ["Sunday draft invoices", "Sun 8am: invoices + unsent Gmail drafts for last week"],
  ["Friday tutor payroll", "Fri 8am: Tutor Payroll lines to review; pays nobody"],
  ["Invoice sent tracker", "Marks invoices Sent when the email leaves Gmail"],
  ["Zelle payments", "Records Zelle payments from bank alerts"],
  ["Daily check", "7:30am summary email + failure alerts"],
];

export default function AutomationLogPage() {
  const { ready, automationLog } = useOffice();
  const [view, setView] = React.useState<View>("all");
  const [open, setOpen] = React.useState<AutomationLogEntry | null>(null);
  const problems = automationLog.filter((l) => l.status === "failed" || l.status === "needs_review");
  const shown = view === "problems" ? problems : automationLog;

  const columns: DataTableColumn<AutomationLogEntry>[] = [
    { id: "at", header: "When", accessor: (l) => l.event_at ?? "", sortable: true, cell: (l) => <span className="whitespace-nowrap">{when(l.event_at)}</span> },
    { id: "workflow", header: "Workflow", accessor: (l) => l.workflow_name ?? l.source ?? "", sortable: true, cell: (l) => <span className="font-medium">{l.workflow_name || l.source || "—"}</span> },
    {
      id: "what",
      header: "Result",
      accessor: (l) => l.notes ?? l.error_message ?? "",
      cell: (l) => <span className="line-clamp-2 max-w-xl text-muted-foreground">{l.error_message || l.notes || "—"}</span>,
    },
    { id: "status", header: "Status", accessor: (l) => l.status, sortable: true, cell: (l) => <StatusBadge status={l.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Automation Log"
        description="One line per automation run that changed something. Quiet runs don't write here."
      />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {WORKFLOWS.map(([name, what]) => (
          <div key={name} className="rounded-xl border bg-card px-4 py-3">
            <div className="text-sm font-medium">{name}</div>
            <div className="text-xs text-muted-foreground">{what}</div>
          </div>
        ))}
      </div>
      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={shown}
          rowKey={(l) => l.id}
          filters={[{ id: "workflow", label: "Workflow", value: (l) => l.workflow_name }]}
          onRowClick={setOpen}
          searchPlaceholder="Search the log…"
          toolbar={
            <FilterChips<View>
              value={view}
              onChange={setView}
              options={[
                ["all", "All runs", automationLog.length],
                ["problems", "Failed or needs review", problems.length],
              ]}
            />
          }
          emptyTitle="No runs logged yet"
          emptyDescription="Entries appear once the workflows are switched on."
        />
      )}
      {open && (
        <FormDialog title={open.workflow_name || "Automation run"} description={open.id} open onOpenChange={(o) => !o && setOpen(null)}>
          <dl className="divide-y rounded-lg border px-3">
            <Detail label="When">{when(open.event_at)}</Detail>
            <Detail label="Status"><StatusBadge status={open.status} /></Detail>
            <Detail label="Action">{[open.action, open.target_table].filter(Boolean).join(" → ")}</Detail>
            <Detail label="Records">{open.target_record_id}</Detail>
            <Detail label="Source">{[open.source, open.source_record_id].filter(Boolean).join(" · ")}</Detail>
            <Detail label="Run">{open.execution_id}</Detail>
            <Detail label="Error">{open.error_message}</Detail>
            <Detail label="Summary">{open.notes}</Detail>
          </dl>
        </FormDialog>
      )}
    </div>
  );
}
