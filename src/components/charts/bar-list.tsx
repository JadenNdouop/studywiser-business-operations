"use client";

export interface BarListDatum {
  name: string;
  value: number;
}

/**
 * Labelled horizontal bars sized against the largest value. Used where a
 * pie or funnel would hide the numbers (few categories, many empty ones).
 */
export function BarList({
  data,
  valueFormatter = (v) => String(v),
  emptyText = "Nothing to show yet.",
}: {
  data: BarListDatum[];
  valueFormatter?: (value: number) => string;
  emptyText?: string;
}) {
  const max = Math.max(0, ...data.map((d) => d.value));
  if (max === 0) return <p className="py-10 text-center text-sm text-muted-foreground">{emptyText}</p>;

  return (
    <ul className="space-y-3">
      {data.map((d) => (
        <li key={d.name} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className={"truncate " + (d.value ? "font-medium" : "text-muted-foreground")}>{d.name}</span>
            <span className={"shrink-0 tabular-nums " + (d.value ? "font-semibold" : "text-muted-foreground")}>
              {valueFormatter(d.value)}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500"
              style={{ width: `${(d.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
