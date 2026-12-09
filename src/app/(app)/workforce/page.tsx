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
import { WorkerFormDialog } from "@/components/workforce/worker-form-dialog";
import { useWorkforce } from "@/lib/workforce/store";
import { useTutoring } from "@/lib/tutoring/store";
import { outstandingForWorker } from "@/lib/workforce/reporting";
import type { Worker } from "@/lib/workforce/types";
import { cn, formatCurrency } from "@/lib/utils";

export default function WorkforcePage() {
  const { ready, workers, records, items, deleteWorker } = useWorkforce();
  const { assignments } = useTutoring();
  const router = useRouter();
  const [editing, setEditing] = React.useState<Worker | null>(null);
  const [deleting, setDeleting] = React.useState<Worker | null>(null);

  const rows = workers;

  // Tutor pay lives on each assignment; show the range a tutor is paid at.
  const activeAssignments = (id: string) =>
    assignments.filter((a) => a.tutor_id === id && a.status === "active");
  const rateText = (w: Worker) => {
    const rates = [...new Set(activeAssignments(w.id).map((a) => a.tutor_hourly_rate).filter((r): r is number => r != null))].sort(
      (a, b) => a - b,
    );
    if (rates.length) return rates.map((r) => formatCurrency(r)).join(" – ") + "/hr";
    return w.compensation_rate != null ? `${formatCurrency(w.compensation_rate)}/hr` : "—";
  };

  const columns: DataTableColumn<Worker>[] = [
    {
      id: "name",
      header: "Name",
      accessor: (w) => `${w.first_name} ${w.last_name}`,
      sortable: true,
      cell: (w) => (
        <div>
          <div className="font-medium">
            {w.first_name} {w.last_name}
          </div>
          {w.email && <div className="text-xs text-muted-foreground">{w.email}</div>}
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      accessor: (w) => w.status,
      cell: (w) => <StatusBadge status={w.status} />,
    },
    {
      id: "students",
      header: "Active assignments",
      align: "right",
      accessor: (w) => activeAssignments(w.id).length,
      sortable: true,
      cell: (w) => <span className="tabular-nums">{activeAssignments(w.id).length || "—"}</span>,
    },
    {
      id: "rate",
      header: "Pay rate",
      align: "right",
      accessor: (w) => rateText(w),
      cell: (w) => <span className="tabular-nums">{rateText(w)}</span>,
    },
    {
      id: "outstanding",
      header: "Outstanding",
      align: "right",
      accessor: (w) => outstandingForWorker(w.id, records, items),
      sortable: true,
      cell: (w) => {
        const out = outstandingForWorker(w.id, records, items);
        return (
          <span
            className={cn(
              "tabular-nums",
              out > 0 && "font-medium text-warning",
            )}
          >
            {formatCurrency(out)}
          </span>
        );
      },
    },
    {
      id: "actions",
      header: "",
      cell: (w) => (
        <div onClick={(e) => e.stopPropagation()} className="text-right">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Worker actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => router.push(`/workforce/${w.id}`)}>
                Open
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setEditing(w)}>
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setDeleting(w)}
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
        title="Tutors"
        description="Everyone who tutors for StudyWiser (Tutors tab), and what each is owed."
        actions={
          <WorkerFormDialog
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> New tutor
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
          rowKey={(w) => w.id}
          filters={[{ id: "status", label: "Status", value: (w) => w.status, defaultValue: "active" }]}
          onRowClick={(w) => router.push(`/workforce/${w.id}`)}
          searchPlaceholder="Search tutors…"
          searchAccessor={(w) =>
            `${w.first_name} ${w.last_name} ${w.role_title ?? ""} ${w.email ?? ""}`
          }
          emptyTitle="No tutors yet"
          emptyDescription="Tutors appear here once an application is approved."
        />
      )}

      {editing && (
        <WorkerFormDialog
          worker={editing}
          open={!!editing}
          onOpenChange={(o) => !o && setEditing(null)}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this worker?"
        description={
          deleting
            ? `${deleting.first_name} ${deleting.last_name}, along with their compensation and payment history, will be removed.`
            : undefined
        }
        confirmLabel="Delete worker"
        onConfirm={() => {
          if (deleting) deleteWorker(deleting.id);
          setDeleting(null);
        }}
      />
    </div>
  );
}
