"use client";

import * as React from "react";

import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/states/loading-state";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useOffice } from "@/lib/office/store";
import type { SheetSetting } from "@/lib/office/types";

const ORDER = ["Billing", "Cancellation", "Payroll", "Automation", "General"];

/** "StandardClientHourlyRate" → "Standard client hourly rate" */
function readable(key: string): string {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function display(s: SheetSetting): string {
  const v = s.value ?? "";
  if (/^(true|false)$/i.test(v)) return /^true$/i.test(v) ? "Yes" : "No";
  if (s.data_type === "Currency" || /Rate$/.test(s.id)) return v === "" ? "—" : `$${v}`;
  if (/Percent$/.test(s.id)) return `${v}%`;
  return v || "—";
}

export default function BusinessRulesPage() {
  const { ready, settings } = useOffice();
  const groups = ORDER.map((c) => [c, settings.filter((s) => (s.category || "General") === c)] as const).filter(([, l]) => l.length);
  const other = settings.filter((s) => s.category && !ORDER.includes(s.category));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Rules"
        description="The Settings tab of the Operations Sheet: rates, strike rules and pay percentages the automations follow. Read-only here — change them in the Sheet so every workflow sees the same value."
      />
      {!ready ? (
        <LoadingState />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {[...groups, ...(other.length ? ([["Other", other]] as const) : [])].map(([cat, list]) => (
            <Card key={cat}>
              <CardHeader>
                <CardTitle>{cat}</CardTitle>
                <CardDescription>{list.length} rule{list.length === 1 ? "" : "s"}</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="divide-y">
                  {list.map((s) => (
                    <div key={s.id} className="flex items-start justify-between gap-4 py-2.5">
                      <div className="min-w-0">
                        <dt className="text-sm font-medium">{readable(s.id)}</dt>
                        {s.description && <p className="text-xs text-muted-foreground">{s.description}</p>}
                        {s.effective_from && <p className="text-xs text-muted-foreground">From {s.effective_from}</p>}
                      </div>
                      <dd className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-semibold tabular-nums">{display(s)}</span>
                        {s.status !== "active" && <StatusBadge status={s.status} />}
                      </dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
