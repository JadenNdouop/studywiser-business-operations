"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";

import { useOpsSignals } from "@/components/shell/use-ops-signals";
import { Skeleton } from "@/components/ui/skeleton";
import type { Tone } from "@/lib/reporting/ops-signals";
import { cn } from "@/lib/utils";

const TONE: Record<Tone, { border: string; num: string }> = {
  urgent: { border: "border-destructive/45 hover:border-destructive/70", num: "text-red-700 dark:text-destructive" },
  warn: { border: "border-warning/60 hover:border-warning/90", num: "text-amber-700 dark:text-warning" },
  info: { border: "border-primary/40 hover:border-primary/65", num: "text-primary" },
};

/** Home's to-do list: each card links to the page where it gets handled. */
export function NeedsAttention() {
  const { ready, cards } = useOpsSignals();

  return (
    <section aria-labelledby="attention-title" className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 id="attention-title" className="text-sm font-semibold">
          Needs attention
        </h2>
        {ready && cards.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {cards.length} thing{cards.length === 1 ? "" : "s"} to look at
          </span>
        )}
      </div>
      {!ready ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[88px] rounded-xl" />
          ))}
        </div>
      ) : cards.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-dashed bg-card px-5 py-4 text-sm text-muted-foreground">
          <CheckCircle2 className="h-5 w-5 text-success" />
          All clear. Nothing is waiting on you right now.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((c) => (
            <Link
              key={c.id}
              href={c.href}
              className={cn(
                "group relative flex flex-col justify-between gap-2 rounded-xl border bg-card px-4 py-3.5 transition hover:-translate-y-px hover:shadow-md",
                TONE[c.tone].border,
              )}
            >
              <div className="flex items-start gap-3">
                <span className={cn("text-2xl font-semibold leading-none tabular-nums", TONE[c.tone].num)}>{c.count}</span>
                <span className="min-w-0 pt-0.5">
                  <span className="block text-sm font-medium leading-snug">{c.title.replace(/^\d+\s/, "")}</span>
                  <span className="block truncate text-xs text-muted-foreground">{c.detail}</span>
                </span>
              </div>
              <ArrowRight className="absolute right-3 top-3.5 h-4 w-4 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
