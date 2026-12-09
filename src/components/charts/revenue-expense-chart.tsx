"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { TrendLineChart } from "./trend-line-chart";
import type { TrendPoint } from "@/lib/reporting/dashboard";

const SERIES = [
  { key: "revenue", label: "Revenue", href: "/finance/revenue" },
  { key: "expenses", label: "Expenses", href: "/finance/expenses", color: "var(--chart-3)" },
];

/**
 * Revenue vs. expenses by month. Click a point to open that month's revenue or
 * expenses; the links below open each full list.
 */
export function RevenueExpenseChart({
  data,
  valueFormatter,
}: {
  data: TrendPoint[];
  valueFormatter?: (value: number | string) => string;
}) {
  const router = useRouter();
  return (
    <div className="space-y-3">
      <TrendLineChart
        data={data}
        xKey="month"
        series={SERIES}
        valueFormatter={valueFormatter}
        onPointClick={(key, d) => {
          const s = SERIES.find((x) => x.key === key);
          if (s) router.push(`${s.href}?month=${d.monthKey}`);
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Click a point to see that month&apos;s details.</span>
        <div className="flex items-center gap-3">
          {SERIES.map((s, i) => (
            <Link
              key={s.key}
              href={s.href}
              className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-medium text-foreground hover:bg-muted"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: s.color ?? `var(--chart-${i + 1})` }}
              />
              {s.label}
              <ChevronRight className="h-3 w-3 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
