"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Plus } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { LoadingState } from "@/components/states/loading-state";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LeadFormDialog } from "@/components/crm/lead-form-dialog";
import { useCrm } from "@/lib/crm/store";
import { ALL_STAGES, type Lead } from "@/lib/crm/types";
import { getStatusMeta } from "@/lib/status";
import { FilterChips } from "@/components/office/detail";

type View = "open" | "finished" | "all";
const FINISHED = new Set<string>(["converted", "lost"]);
import { humanizeStatus } from "@/lib/status";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

function followUpTone(date?: string): string {
  if (!date) return "text-muted-foreground";
  const today = new Date().toISOString().slice(0, 10);
  if (date < today) return "text-destructive font-medium";
  if (date === today) return "text-warning font-medium";
  return "";
}

export default function LeadsPage() {
  const { ready, leads, deleteLead } = useCrm();
  const router = useRouter();
  const [editing, setEditing] = React.useState<Lead | null>(null);
  const [deleting, setDeleting] = React.useState<Lead | null>(null);

  // Enrolled (converted) and Lost registrations are finished: hidden unless asked for.
  const [view, setView] = React.useState<View>("open");
  const open = leads.filter((l) => !FINISHED.has(l.pipeline_stage));
  const finished = leads.filter((l) => FINISHED.has(l.pipeline_stage));
  const rows = view === "open" ? open : view === "finished" ? finished : leads;

  const columns: DataTableColumn<Lead>[] = [
    {
      id: "name",
      header: "Family",
      accessor: (l) => l.guardian_name,
      sortable: true,
      cell: (l) => (
        <div className="min-w-0">
          <div className="font-medium">{l.guardian_name}</div>
          {l.student_name && (
            <div className="text-xs text-muted-foreground">
              {l.student_name}
              {l.grade ? ` · ${l.grade}` : ""}
            </div>
          )}
        </div>
      ),
    },
    {
      id: "subject",
      header: "Subject",
      accessor: (l) => l.subject_needed ?? "",
      cell: (l) => l.subject_needed ?? "—",
    },
    {
      id: "stage",
      header: "Stage",
      accessor: (l) => l.pipeline_stage,
      sortable: true,
      cell: (l) => <StatusBadge status={l.pipeline_stage} />,
    },
    {
      id: "source",
      header: "Source",
      accessor: (l) => (l.lead_source ? humanizeStatus(l.lead_source) : ""),
      cell: (l) => (l.lead_source ? humanizeStatus(l.lead_source) : "—"),
    },
    {
      id: "value",
      header: "Est. value",
      align: "right",
      accessor: (l) => l.estimated_value ?? 0,
      sortable: true,
      cell: (l) =>
        l.estimated_value != null ? formatCurrency(l.estimated_value) : "—",
    },
    {
      id: "followup",
      header: "Next follow-up",
      accessor: (l) => l.next_follow_up_date ?? "",
      sortable: true,
      cell: (l) => (
        <span className={cn(followUpTone(l.next_follow_up_date))}>
          {formatDate(l.next_follow_up_date)}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: (l) => (
        <div onClick={(e) => e.stopPropagation()} className="text-right">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Lead actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => router.push(`/crm/leads/${l.id}`)}>
                Open
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setEditing(l)}>
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setDeleting(l)}
              >
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Registrations"
        description="Families who signed up on the website. Enrolled and lost registrations move out of the way; see them under Enrolled or lost."
        actions={
          <LeadFormDialog
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> New registration
              </Button>
            }
          />
        }
      />

      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          rowKey={(l) => l.id}
          toolbar={
            <FilterChips<View>
              value={view}
              onChange={setView}
              options={[
                ["open", "In progress", open.length],
                ["finished", "Enrolled or lost", finished.length],
                ["all", "All", leads.length],
              ]}
            />
          }
          filters={[
            {
              id: "stage",
              label: "Stage",
              value: (l) => l.pipeline_stage,
              options: ALL_STAGES.map((s): [string, string] => [s, getStatusMeta(s).label]),
            },
            { id: "source", label: "Source", value: (l) => l.lead_source },
          ]}
          onRowClick={(l) => router.push(`/crm/leads/${l.id}`)}
          searchPlaceholder="Search registrations…"
          searchAccessor={(l) =>
            [
              l.guardian_name,
              l.student_name,
              l.subject_needed,
              l.email,
              l.phone,
              l.location,
            ]
              .filter(Boolean)
              .join(" ")
          }
          emptyTitle="No registrations yet"
          emptyDescription="Registrations arrive from the website form."
        />
      )}

      {/* Edit dialog (controlled) */}
      {editing && (
        <LeadFormDialog
          lead={editing}
          open={!!editing}
          onOpenChange={(o) => !o && setEditing(null)}
        />
      )}

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this lead?"
        description={
          deleting
            ? `"${deleting.guardian_name}" and its activity history will be removed. This can't be undone.`
            : undefined
        }
        confirmLabel="Delete lead"
        onConfirm={() => {
          if (deleting) deleteLead(deleting.id);
          setDeleting(null);
        }}
      />
    </div>
  );
}
