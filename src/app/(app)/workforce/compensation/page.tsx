"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { LoadingState } from "@/components/states/loading-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CompensationFormDialog } from "@/components/workforce/compensation-form-dialog";
import { useWorkforce } from "@/lib/workforce/store";
import { isRecordPaid } from "@/lib/workforce/reporting";
import type { CompensationRecord } from "@/lib/workforce/types";
import { formatCurrency, formatDate } from "@/lib/utils";

/** One tutor's pay for one week: the payroll lines for that week added together. */
type Week = {
  key: string;
  worker_id: string;
  workerName: string;
  period_start: string;
  period_end: string;
  sessions: number;
  hours: number;
  rates: number[];
  earned: number;
  paid: number; // how many of the week's lines are paid
};

export default function CompensationPage() {
  const { ready, workers, records, items } = useWorkforce();
  const router = useRouter();
  const [workerId, setWorkerId] = React.useState<string>("");

  const weeks = React.useMemo<Week[]>(() => {
    const nameById = new Map(workers.map((w) => [w.id, `${w.first_name} ${w.last_name}`]));
    const byWeek = new Map<string, Week>();
    for (const r of records as CompensationRecord[]) {
      const key = `${r.worker_id}|${r.period_start}`;
      const w =
        byWeek.get(key) ??
        ({
          key,
          worker_id: r.worker_id,
          workerName: nameById.get(r.worker_id) ?? "Unknown",
          period_start: r.period_start,
          period_end: r.period_end,
          sessions: 0,
          hours: 0,
          rates: [],
          earned: 0,
          paid: 0,
        } as Week);
      w.sessions++;
      w.hours += r.units ?? 0;
      if (!w.rates.includes(r.rate)) w.rates.push(r.rate);
      w.earned = Math.round((w.earned + r.amount_earned) * 100) / 100;
      if (isRecordPaid(r.id, items)) w.paid++;
      byWeek.set(key, w);
    }
    return [...byWeek.values()].sort(
      (a, b) => b.period_end.localeCompare(a.period_end) || a.workerName.localeCompare(b.workerName),
    );
  }, [workers, records, items]);

  const selectedWorker = workers.find((w) => w.id === workerId);
  const status = (w: Week) => (w.paid === w.sessions ? "paid" : w.paid === 0 ? "unpaid" : "part_paid");

  const columns: DataTableColumn<Week>[] = [
    {
      id: "worker",
      header: "Tutor",
      accessor: (w) => w.workerName,
      sortable: true,
      cell: (w) => <span className="whitespace-nowrap font-medium">{w.workerName}</span>,
    },
    {
      id: "period",
      header: "Week",
      accessor: (w) => w.period_end,
      sortable: true,
      cell: (w) => (
        <span className="whitespace-nowrap text-sm">
          {formatDate(w.period_start)} – {formatDate(w.period_end)}
        </span>
      ),
    },
    {
      id: "sessions",
      header: "Sessions",
      align: "right",
      accessor: (w) => w.sessions,
      sortable: true,
      cell: (w) => <span className="tabular-nums">{w.sessions}</span>,
    },
    {
      id: "hours",
      header: "Hours",
      align: "right",
      accessor: (w) => w.hours,
      cell: (w) => <span className="tabular-nums">{Math.round(w.hours * 100) / 100}</span>,
    },
    {
      id: "rate",
      header: "Rate",
      align: "right",
      accessor: (w) => w.rates[0] ?? 0,
      cell: (w) => (
        <span className="whitespace-nowrap tabular-nums">
          {w.rates.sort((a, b) => a - b).map((r) => formatCurrency(r)).join(" / ")}
        </span>
      ),
    },
    {
      id: "earned",
      header: "Earned",
      align: "right",
      accessor: (w) => w.earned,
      sortable: true,
      cell: (w) => <span className="font-medium tabular-nums">{formatCurrency(w.earned)}</span>,
    },
    {
      id: "status",
      header: "Status",
      accessor: status,
      cell: (w) =>
        status(w) === "paid" ? (
          <Badge variant="secondary">Paid</Badge>
        ) : (
          <Badge className="bg-warning/15 text-warning hover:bg-warning/15">
            {status(w) === "unpaid" ? "Unpaid" : `${w.sessions - w.paid} of ${w.sessions} unpaid`}
          </Badge>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tutor Payroll"
        description="What each tutor earned each week (Sunday to Saturday), from the Tutor Payroll tab. The Friday payroll adds last week's sessions."
      />

      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={weeks}
          rowKey={(w) => w.key}
          onRowClick={(w) => router.push(`/workforce/${w.worker_id}`)}
          filters={[
            { id: "tutor", label: "Tutor", value: (w) => w.workerName },
            { id: "status", label: "Status", value: status },
          ]}
          searchPlaceholder="Search by tutor…"
          searchAccessor={(w) => w.workerName}
          emptyTitle="No payroll lines yet"
          emptyDescription="The Friday payroll adds each week's sessions."
          toolbar={
            <div className="flex items-center gap-2">
              <Select value={workerId} onValueChange={setWorkerId}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Choose a worker…" />
                </SelectTrigger>
                <SelectContent>
                  {workers.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.first_name} {w.last_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedWorker && (
                <CompensationFormDialog
                  worker={selectedWorker}
                  trigger={
                    <Button>
                      <Plus className="h-4 w-4" /> Log compensation
                    </Button>
                  }
                />
              )}
            </div>
          }
        />
      )}
    </div>
  );
}
