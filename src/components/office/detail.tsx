/** Label/value rows for the office detail dialogs. */
export function Detail({ label, children }: { label: string; children?: React.ReactNode }) {
  if (children === undefined || children === null || children === "") return null;
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap break-words">{children}</dd>
    </div>
  );
}

/** "Dec 9, 2026, 3:04 PM" in New York time, or "—". */
export function when(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "Dec 9, 2026" for table cells. */
export function shortDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });
}

/** A row of filter chips used on the office tables' toolbars. */
export function FilterChips<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: [T, string, number?][];
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="tablist">
      {options.map(([v, label, n]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={
            "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors " +
            (value === v
              ? "border-primary/30 bg-primary/10 text-primary"
              : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground")
          }
        >
          {label}
          {n !== undefined && <span className="tabular-nums opacity-70">{n}</span>}
        </button>
      ))}
    </div>
  );
}
