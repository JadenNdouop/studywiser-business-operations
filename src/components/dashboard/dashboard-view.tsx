"use client";

import * as React from "react";
import {
  BellRing,
  CalendarCheck,
  CheckCircle2,
  GraduationCap,
  TrendingUp,
  Wallet,
} from "lucide-react";

import { NeedsAttention } from "@/components/dashboard/needs-attention";
import { DemoBanner } from "@/components/demo-banner";
import { KpiCard } from "@/components/kpi-card";
import { StatusBadge } from "@/components/status-badge";
import { LoadingState } from "@/components/states/loading-state";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TrendLineChart } from "@/components/charts/trend-line-chart";
import { BarList } from "@/components/charts/bar-list";
import { FunnelChart } from "@/components/charts/funnel-chart";
import { useCrm } from "@/lib/crm/store";
import { useFinance } from "@/lib/finance/store";
import { useOperations } from "@/lib/operations/store";
import { useTutoring } from "@/lib/tutoring/store";
import { today } from "@/lib/finance/reporting";
import { weekStats } from "@/lib/reporting/ops-signals";
import {
  attentionItems,
  dashboardKpis,
  pipelineFunnel,
  revenueByFamilyThisMonth,
  revenueExpenseTrend,
} from "@/lib/reporting/dashboard";
import { formatCurrency, formatNumber } from "@/lib/utils";

const compactCurrency = (v: number | string) =>
  formatCurrency(Number(v), { notation: "compact" });

/**
 * The executive dashboard. Every number here is computed live from the domain
 * stores via /lib/reporting — nothing is hardcoded.
 */
export function DashboardView() {
  const crm = useCrm();
  const finance = useFinance();
  const ops = useOperations();
  const tutoring = useTutoring();

  const ready = crm.ready && finance.ready && ops.ready && tutoring.ready;

  const week = React.useMemo(
    () => weekStats(tutoring.sessions, tutoring.students, tutoring.assignments, today()),
    [tutoring.sessions, tutoring.students, tutoring.assignments],
  );
  const weekDelta =
    week.lastWeekSessions > 0 ? ((week.sessions - week.lastWeekSessions) / week.lastWeekSessions) * 100 : undefined;

  const kpis = React.useMemo(
    () =>
      dashboardKpis(
        finance.revenue,
        finance.expenses,
        finance.invoices,
        crm.clients,
      ),
    [finance.revenue, finance.expenses, finance.invoices, crm.clients],
  );

  const trend = React.useMemo(
    () => revenueExpenseTrend(finance.revenue, finance.expenses),
    [finance.revenue, finance.expenses],
  );

  const byFamily = React.useMemo(
    () => revenueByFamilyThisMonth(finance.revenue, crm.clients),
    [finance.revenue, crm.clients],
  );

  const funnel = React.useMemo(
    () => pipelineFunnel(crm.leads),
    [crm.leads],
  );

  const attention = React.useMemo(
    () =>
      // Overdue invoices already lead the Needs attention panel above.
      attentionItems(
        finance.invoices,
        crm.leads,
        ops.tasks,
        ops.vendors,
        ops.subscriptions,
        ops.events,
      ).filter((i) => i.id !== "overdue-invoices"),
    [
      finance.invoices,
      crm.leads,
      ops.tasks,
      ops.vendors,
      ops.subscriptions,
      ops.events,
    ],
  );

  return (
    <div className="space-y-6">
      <Greeting />

      <DemoBanner />

      <NeedsAttention />

      {!ready ? (
        <LoadingState />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Sessions this week"
              value={`${formatNumber(week.sessions)} session${week.sessions === 1 ? "" : "s"}`}
              icon={CalendarCheck}
              delta={weekDelta}
              deltaLabel={`${week.hours} hr${week.hours === 1 ? "" : "s"} · vs. same days last week`}
            />
            <KpiCard
              label="Revenue (this month)"
              value={formatCurrency(kpis.revenueThisMonth)}
              icon={TrendingUp}
              delta={kpis.revenueDelta}
            />
            <KpiCard
              label="Outstanding balance"
              value={formatCurrency(kpis.outstandingReceivable)}
              icon={Wallet}
              invertTrend
            />
            <KpiCard
              label="Active students"
              value={formatNumber(week.activeStudents)}
              icon={GraduationCap}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Revenue &amp; Expenses</CardTitle>
                <CardDescription>Last 6 months (cash basis)</CardDescription>
              </CardHeader>
              <CardContent>
                <TrendLineChart
                  data={trend}
                  xKey="month"
                  series={[
                    { key: "revenue", label: "Revenue" },
                    {
                      key: "expenses",
                      label: "Expenses",
                      color: "var(--chart-3)",
                    },
                  ]}
                  valueFormatter={compactCurrency}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Revenue by family</CardTitle>
                <CardDescription>This month so far</CardDescription>
              </CardHeader>
              <CardContent>
                <BarList
                  data={byFamily}
                  valueFormatter={(v) => formatCurrency(v)}
                  emptyText="No payments recorded this month yet."
                />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Registrations by stage</CardTitle>
                <CardDescription>Where every family registration stands</CardDescription>
              </CardHeader>
              <CardContent>
                <FunnelChart data={funnel} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-muted-foreground" />
                  Coming up
                </CardTitle>
                <CardDescription>Renewals, follow-ups and dates on the calendar</CardDescription>
              </CardHeader>
              <CardContent>
                {attention.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                    <CheckCircle2 className="h-4 w-4 text-success" />
                    Nothing coming up.
                  </div>
                ) : (
                  <ul className="divide-y">
                    {attention.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.meta}
                          </p>
                        </div>
                        <StatusBadge status={item.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

/** "Good morning" + today's date, in New York time. */
function Greeting() {
  const [now] = React.useState(() => new Date());
  const hour = Number(now.toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false }));
  const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const date = now.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric" });
  return (
    <div className="space-y-1">
      <p className="text-sm text-muted-foreground">{date}</p>
      <h1 className="text-2xl font-semibold tracking-tight">{part}</h1>
    </div>
  );
}
