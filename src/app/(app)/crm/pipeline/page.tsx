"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, MoreHorizontal, Plus } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/states/loading-state";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LeadFormDialog } from "@/components/crm/lead-form-dialog";
import { useCrm } from "@/lib/crm/store";
import { ALL_STAGES, PIPELINE_STAGES, type Lead, type PipelineStage } from "@/lib/crm/types";
import { getStatusMeta, humanizeStatus } from "@/lib/status";
import { cn, formatCurrency } from "@/lib/utils";

// Stages a card can be moved to from the board. "Converted" is intentionally
// excluded — converting creates a client and is done from the lead's page.
const MOVE_TARGETS = ALL_STAGES.filter((s) => s !== "converted");

// Stages still being worked fit side by side; finished ones sit below.
const OPEN_STAGES = PIPELINE_STAGES.filter((s) => s !== "converted");
const CLOSED_STAGES: PipelineStage[] = ["converted", "lost"];

const DOT: Record<string, string> = {
  success: "bg-success",
  warning: "bg-warning",
  info: "bg-info",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground",
  default: "bg-primary",
  secondary: "bg-muted-foreground",
  outline: "bg-muted-foreground",
};

export default function PipelinePage() {
  const { ready, leads, setLeadStage } = useCrm();
  const router = useRouter();
  const [showClosed, setShowClosed] = React.useState(false);

  const byStage = React.useMemo(() => {
    const map = new Map<PipelineStage, Lead[]>();
    for (const s of ALL_STAGES) map.set(s, []);
    for (const l of leads) map.get(l.pipeline_stage)?.push(l);
    return map;
  }, [leads]);

  const openCount = OPEN_STAGES.reduce((n, s) => n + (byStage.get(s)?.length ?? 0), 0);
  const closedCount = CLOSED_STAGES.reduce((n, s) => n + (byStage.get(s)?.length ?? 0), 0);
  const open = (id: string) => router.push(`/crm/leads/${id}`);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pipeline"
        description="Registrations still in progress, by stage. Use a card's menu to move it along."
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
        <>
          <section className="space-y-3">
            <h2 className="text-sm font-medium text-muted-foreground">
              In progress · {openCount}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {OPEN_STAGES.map((stage) => {
                const items = byStage.get(stage) ?? [];
                return (
                  <div key={stage} className="min-w-0">
                    <StageHeading stage={stage} items={items} />
                    <div className="flex min-h-[96px] flex-col gap-2 rounded-xl border bg-muted/30 p-2">
                      {items.length === 0 ? (
                        <p className="px-2 py-6 text-center text-xs text-muted-foreground">Nobody here</p>
                      ) : (
                        items.map((l) => (
                          <LeadCard key={l.id} lead={l} onOpen={open} onMove={setLeadStage} />
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border bg-card">
            <button
              type="button"
              onClick={() => setShowClosed((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left"
            >
              <span className="flex items-center gap-4 text-sm">
                <span className="font-medium">Finished</span>
                {CLOSED_STAGES.map((stage) => {
                  const meta = getStatusMeta(stage);
                  return (
                    <span key={stage} className="flex items-center gap-1.5 text-muted-foreground">
                      <span className={cn("h-2 w-2 rounded-full", DOT[meta.variant] ?? DOT.default)} />
                      {meta.label} {byStage.get(stage)?.length ?? 0}
                    </span>
                  );
                })}
              </span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                {showClosed ? "Hide" : `Show ${closedCount}`}
                <ChevronDown className={cn("h-4 w-4 transition-transform", showClosed && "rotate-180")} />
              </span>
            </button>
            {showClosed && (
              <div className="grid gap-4 border-t p-4 md:grid-cols-2">
                {CLOSED_STAGES.map((stage) => {
                  const items = byStage.get(stage) ?? [];
                  return (
                    <div key={stage} className="min-w-0">
                      <StageHeading stage={stage} items={items} />
                      {items.length === 0 ? (
                        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                          Nobody here
                        </p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {items.map((l) => (
                            <LeadCard key={l.id} lead={l} onOpen={open} onMove={setLeadStage} />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function StageHeading({ stage, items }: { stage: PipelineStage; items: Lead[] }) {
  const meta = getStatusMeta(stage);
  const total = items.reduce((sum, l) => sum + (l.estimated_value ?? 0), 0);
  return (
    <div className="mb-2 flex items-center justify-between gap-2 px-1">
      <div className="flex min-w-0 items-center gap-2">
        <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT[meta.variant] ?? DOT.default)} />
        <span className="truncate text-sm font-medium" title={meta.label}>{meta.label}</span>
        <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{items.length}</span>
      </div>
      {total > 0 && <span className="text-xs tabular-nums text-muted-foreground">{formatCurrency(total)}</span>}
    </div>
  );
}

function LeadCard({
  lead: l,
  onOpen,
  onMove,
}: {
  lead: Lead;
  onOpen: (id: string) => void;
  onMove: (id: string, stage: PipelineStage) => void;
}) {
  return (
    <div
      onClick={() => onOpen(l.id)}
      className="group cursor-pointer rounded-lg border bg-card p-3 shadow-sm transition-colors hover:border-primary/40"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{l.guardian_name}</p>
          {(l.student_name || l.subject_needed) && (
            <p className="truncate text-xs text-muted-foreground">
              {[l.student_name, l.subject_needed].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0 opacity-60 group-hover:opacity-100"
                aria-label="Move registration"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onOpen(l.id)}>Open</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Move to</DropdownMenuLabel>
              {MOVE_TARGETS.filter((s) => s !== l.pipeline_stage).map((s) => (
                <DropdownMenuItem key={s} onClick={() => onMove(l.id, s)}>
                  {humanizeStatus(s)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {l.estimated_value != null && (
        <p className="mt-2 text-xs font-medium tabular-nums text-muted-foreground">
          {formatCurrency(l.estimated_value)}
        </p>
      )}
    </div>
  );
}
