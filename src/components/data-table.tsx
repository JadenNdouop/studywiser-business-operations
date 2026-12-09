"use client";

import * as React from "react";
import {
  ChevronDown,
  ChevronsUpDown,
  ChevronUp,
  Search,
  X,
} from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/empty-state";
import { LoadingState } from "@/components/states/loading-state";
import { getStatusMeta } from "@/lib/status";
import { cn, formatDate } from "@/lib/utils";

export interface DataTableColumn<T> {
  /** Stable id for the column. */
  id: string;
  header: React.ReactNode;
  /** Value used for the default cell, sorting, and search. */
  accessor?: (row: T) => string | number | null | undefined;
  /** Custom cell renderer (falls back to the accessor value). */
  cell?: (row: T) => React.ReactNode;
  sortable?: boolean;
  align?: "left" | "right" | "center";
  className?: string;
  headerClassName?: string;
}

/**
 * A dropdown filter on the toolbar. Options default to the distinct values
 * found in the data (status tokens get their proper labels).
 */
export interface DataTableFilter<T> {
  id: string;
  label: string;
  value: (row: T) => string | null | undefined;
  options?: [string, string][];
  /** Selected on first render, e.g. "active". */
  defaultValue?: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A "Month" filter over a date field, newest month first (e.g. "Dec 2026"). */
export function monthFilter<T>(
  rows: T[],
  date: (row: T) => string | null | undefined,
  defaultValue?: string | null,
): DataTableFilter<T> {
  const month = (r: T) => date(r)?.slice(0, 7) || undefined;
  const keys = [...new Set(rows.map(month).filter((k): k is string => !!k))].sort().reverse();
  return {
    id: "month",
    label: "Month",
    value: month,
    options: keys.map((k): [string, string] => [
      k,
      new Date(`${k}-01T00:00:00`).toLocaleString("en-US", { month: "short", year: "numeric" }),
    ]),
    defaultValue: defaultValue && /^\d{4}-\d{2}$/.test(defaultValue) ? defaultValue : undefined,
  };
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  isLoading?: boolean;
  /** Show the search box. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Custom searchable text per row (defaults to all column accessor values). */
  searchAccessor?: (row: T) => string;
  /** Extra controls rendered on the toolbar, right of the search box. */
  toolbar?: React.ReactNode;
  /** Dropdown filters shown on the toolbar. */
  filters?: DataTableFilter<T>[];
  onRowClick?: (row: T) => void;
  pageSize?: number;
  pageSizeOptions?: number[];
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

type SortState = { columnId: string; dir: "asc" | "desc" } | null;

const alignClass = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
} as const;

export function DataTable<T>({
  columns,
  data = [],
  rowKey,
  isLoading = false,
  searchable = true,
  searchPlaceholder = "Search…",
  searchAccessor,
  toolbar,
  filters = [],
  onRowClick,
  pageSize: initialPageSize = 10,
  pageSizeOptions = [10, 25, 50],
  emptyTitle = "Nothing here yet",
  emptyDescription,
  className,
}: DataTableProps<T>) {
  const [query, setQuery] = React.useState("");
  const initialPicks = React.useMemo(
    () => Object.fromEntries(filters.filter((f) => f.defaultValue).map((f) => [f.id, f.defaultValue!])),
    // Only on first render: later changes are the user's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [picks, setPicks] = React.useState<Record<string, string>>(initialPicks);
  const filterOptions = React.useMemo(
    () =>
      filters.map((f) => {
        if (f.options) return f.options;
        const seen = new Set<string>();
        for (const row of data) {
          const v = f.value(row);
          if (v) seen.add(v);
        }
        return [...seen]
          .map((v): [string, string] => [v, /^[a-z0-9_]+$/.test(v) ? getStatusMeta(v).label : v])
          .sort((a, b) => a[1].localeCompare(b[1]));
      }),
    [filters, data],
  );
  const activeFilters = filters.filter((f) => picks[f.id]);
  const [sort, setSort] = React.useState<SortState>(null);
  const [page, setPage] = React.useState(0);
  const [pageSize, setPageSize] = React.useState(initialPageSize);

  const rowSearchText = React.useCallback(
    (row: T) => {
      if (searchAccessor) return searchAccessor(row).toLowerCase();
      return columns
        .map((c) => (c.accessor ? c.accessor(row) : ""))
        .filter((v) => v != null && v !== "")
        .join(" ")
        .toLowerCase();
    },
    [columns, searchAccessor],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.filter(
      (row) =>
        activeFilters.every((f) => (f.value(row) ?? "") === picks[f.id]) &&
        (!q || rowSearchText(row).includes(q)),
    );
  }, [data, query, rowSearchText, activeFilters, picks]);
  const narrowed = Boolean(query.trim()) || activeFilters.length > 0;

  const sorted = React.useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.id === sort.columnId);
    if (!col?.accessor) return filtered;
    const accessor = col.accessor;
    const factor = sort.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = accessor(a);
      const bv = accessor(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") {
        return (av - bv) * factor;
      }
      return String(av).localeCompare(String(bv)) * factor;
    });
  }, [filtered, sort, columns]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = sorted.slice(
    currentPage * pageSize,
    currentPage * pageSize + pageSize,
  );

  function toggleSort(columnId: string) {
    setSort((prev) => {
      if (!prev || prev.columnId !== columnId) return { columnId, dir: "asc" };
      if (prev.dir === "asc") return { columnId, dir: "desc" };
      return null;
    });
  }

  return (
    <div className={cn("space-y-3", className)}>
      {(searchable || toolbar || filters.length > 0) && (
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          {searchable ? (
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                placeholder={searchPlaceholder}
                className="pl-8"
                aria-label="Search table"
              />
            </div>
          ) : (
            <div />
          )}
          {(toolbar || filters.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {toolbar}
              {filters.map((f, i) => (
                <label
                  key={f.id}
                  className={cn(
                    "relative flex h-9 items-center rounded-lg border bg-card pl-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/40",
                    picks[f.id] && "border-primary/40 bg-primary/5",
                  )}
                >
                  <span className="pointer-events-none whitespace-nowrap text-muted-foreground">{f.label}:</span>
                  <select
                    value={picks[f.id] ?? ""}
                    onChange={(e) => {
                      setPicks((p) => ({ ...p, [f.id]: e.target.value }));
                      setPage(0);
                    }}
                    className="h-full max-w-48 cursor-pointer appearance-none truncate bg-transparent pl-1.5 pr-8 font-medium outline-none [field-sizing:content]"
                  >
                    <option value="">All</option>
                    {filterOptions[i].map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-muted-foreground" />
                </label>
              ))}
              {activeFilters.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPicks({});
                    setPage(0);
                  }}
                  className="text-muted-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_0_rgb(16_24_40/0.04)]">
        {isLoading ? (
          <div className="p-4">
            <LoadingState columns={columns.length} />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((col) => {
                  const isSorted = sort?.columnId === col.id;
                  return (
                    <TableHead
                      key={col.id}
                      className={cn(
                        col.align && alignClass[col.align],
                        col.headerClassName,
                      )}
                    >
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(col.id)}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          {col.header}
                          {isSorted ? (
                            sort?.dir === "asc" ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )
                          ) : (
                            <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columns.length} className="p-0">
                    <EmptyState
                      className="border-0"
                      title={narrowed && data.length > 0 ? "No matches" : emptyTitle}
                      description={
                        narrowed && data.length > 0
                          ? "Nothing matches the search or filters."
                          : emptyDescription
                      }
                    />
                  </TableCell>
                </TableRow>
              ) : (
                pageRows.map((row) => (
                  <TableRow
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={onRowClick ? "cursor-pointer" : undefined}
                  >
                    {columns.map((col) => (
                      <TableCell
                        key={col.id}
                        className={cn(
                          col.align && alignClass[col.align],
                          col.className,
                        )}
                      >
                        {col.cell ? col.cell(row) : defaultCell(col.accessor?.(row))}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}
      </div>

      {!isLoading && sorted.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {narrowed
              ? `${sorted.length} of ${data.length} ${data.length === 1 ? "record" : "records"}`
              : `${sorted.length} ${sorted.length === 1 ? "record" : "records"}`}
          </p>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Rows
              <span className="relative">
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(0);
                  }}
                  className="h-8 cursor-pointer appearance-none rounded-md border border-input bg-card pl-3 pr-8 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  {pageSizeOptions.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              </span>
            </label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">
                Page {currentPage + 1} of {pageCount}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(Math.max(0, currentPage - 1))}
                disabled={currentPage === 0}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(Math.min(pageCount - 1, currentPage + 1))}
                disabled={currentPage >= pageCount - 1}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Plain cell value: dates read as "Dec 8, 2026", empty as a dash. */
function defaultCell(v: string | number | null | undefined): React.ReactNode {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string" && ISO_DATE.test(v)) return <span className="whitespace-nowrap">{formatDate(v)}</span>;
  return v;
}
