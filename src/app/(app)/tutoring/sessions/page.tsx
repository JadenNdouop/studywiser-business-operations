"use client";

import * as React from "react";

import { Check } from "lucide-react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/states/loading-state";
import { StatusBadge } from "@/components/status-badge";
import { SelectField, TextField, readForm } from "@/components/tutoring/fields";
import { useNames } from "@/components/tutoring/lookups";
import { useTutoring } from "@/lib/tutoring/store";
import {
  ATTENDANCE_STATUSES,
  BILLING_STATUSES,
  REVIEW_STATUSES,
  type Session,
} from "@/lib/tutoring/types";
import { formatCurrency, formatDate, formatTimeRange } from "@/lib/utils";

export default function SessionsPage() {
  const { ready, sessions, assignments, updateSession, updateSessions } = useTutoring();
  const names = useNames();
  const [editing, setEditing] = React.useState<Session | null>(null);
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [confirmAll, setConfirmAll] = React.useState(false);
  const [reviewing, setReviewing] = React.useState(false);

  const waiting = sessions.filter((s) => needsReview(s));
  const pickedIds = [...picked].filter((id) => waiting.some((s) => s.id === id));
  const approve = (ids: string[]) => {
    if (!ids.length) return;
    updateSessions(ids, { review_status: "approved" });
    setPicked(new Set());
  };
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  // What the family is charged and the tutor earns. Recorded amounts come from the
  // Sunday invoice run and the Monday payroll run; until then, show the expected
  // amount from the assignment's rates (in grey, marked "est.").
  const amounts = (s: Session): { charge: Est; pay: Est } => {
    const a = assignments.find((x) => x.id === s.assignment_id);
    const minutes = s.billable_minutes ?? s.actual_minutes ?? 0;
    // We bill and pay by the hour: anything shorter counts as the minimum (same rule as the workflows).
    const est = (rate?: number, mins = minutes): Est =>
      rate != null && mins > 0
        ? { value: Math.round((rate * Math.max(mins, MIN_BILLED_MINUTES) * 100) / 60) / 100, estimate: true }
        : null;
    const charge: Est =
      s.client_charge != null
        ? { value: s.client_charge, estimate: false }
        : s.billing_status === "not_billable"
          ? null
          : est(s.client_hourly_rate ?? a?.client_hourly_rate);
    const pay: Est =
      s.tutor_compensation != null
        ? { value: s.tutor_compensation, estimate: false }
        : s.attendance_status === "completed"
          ? est(s.tutor_hourly_rate ?? a?.tutor_hourly_rate, s.payable_minutes ?? s.actual_minutes ?? 0)
          : null;
    return { charge, pay };
  };

  const allColumns: DataTableColumn<Session>[] = [
    {
      id: "pick",
      header: "",
      accessor: () => "",
      className: "w-8 pr-0",
      cell: (s) =>
        needsReview(s) ? (
          <input
            type="checkbox"
            aria-label="Select for approval"
            checked={picked.has(s.id)}
            onClick={(e) => e.stopPropagation()}
            onChange={() => toggle(s.id)}
            className="size-4 cursor-pointer accent-[var(--primary)]"
          />
        ) : null,
    },
    {
      id: "date",
      header: "Date",
      accessor: (s) => s.session_date ?? "",
      sortable: true,
      cell: (s) => (
        <div>
          <div className="whitespace-nowrap font-medium">{formatDate(s.session_date)}</div>
          <div className="whitespace-nowrap text-xs text-muted-foreground">
            {[formatTimeRange(s.start_time, s.end_time), s.actual_minutes != null ? `${s.actual_minutes} min` : ""]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
      ),
    },
    { id: "tutor", header: "Tutor", accessor: (s) => names.tutor(s.tutor_id), sortable: true, className: "whitespace-nowrap" },
    { id: "parent", header: "Family", accessor: (s) => names.parent(s.parent_id), sortable: true, className: "whitespace-nowrap" },
    { id: "assignment", header: "Assignment", accessor: (s) => (s.assignment_id ? names.assignment(s.assignment_id) : "Not linked") },
    {
      id: "attendance",
      header: "Attendance",
      accessor: (s) => s.attendance_status ?? "",
      sortable: true,
      cell: (s) => (s.attendance_status ? <StatusBadge status={s.attendance_status} /> : "—"),
    },
    {
      id: "charge",
      header: "Family charge",
      accessor: (s) => amounts(s).charge?.value ?? 0,
      cell: (s) => <Amount a={amounts(s).charge} />,
    },
    {
      id: "pay",
      header: "Tutor pay",
      accessor: (s) => amounts(s).pay?.value ?? 0,
      cell: (s) => <Amount a={amounts(s).pay} />,
    },
    {
      id: "review",
      header: "Review",
      accessor: (s) => s.review_status ?? "",
      cell: (s) =>
        needsReview(s) ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 px-2 text-xs"
            onClick={(e) => {
              e.stopPropagation();
              approve([s.id]);
            }}
          >
            <Check className="size-3.5" /> Approve
          </Button>
        ) : null,
    },
    {
      id: "billing",
      header: "Billing",
      accessor: (s) => s.billing_status ?? "",
      cell: (s) => (s.billing_status ? <StatusBadge status={s.billing_status} /> : "—"),
    },
  ];

  // The tick boxes and Approve buttons only take up room while something needs review.
  const showReview = reviewing && waiting.length > 0;
  // In review mode the money columns make way for the tick boxes and Approve buttons.
  const columns = showReview
    ? allColumns.filter((c) => c.id !== "charge" && c.id !== "pay")
    : allColumns.filter((c) => c.id !== "pick" && c.id !== "review");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sessions"
        description="Every logged session from the Sessions tab. Click one to fix its attendance, link it to an assignment, or review it."
      />
      {ready && waiting.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f3c99f] bg-[#fde8d8]/60 px-4 py-3 text-sm">
          <span>
            <span className="font-medium">{waiting.length === 1 ? "1 session needs" : `${waiting.length} sessions need`} review.</span>{" "}
            {showReview && (
              <span className="text-muted-foreground">
                Approve one with its button, tick several and approve them together, or approve them all.
              </span>
            )}
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setReviewing((r) => !r);
                setPicked(new Set());
              }}
            >
              {showReview ? "Show all sessions" : "Review them"}
            </Button>
            {pickedIds.length > 0 && (
              <>
                <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>
                  Clear
                </Button>
                <Button size="sm" onClick={() => approve(pickedIds)}>
                  <Check className="size-4" /> Approve {pickedIds.length} selected
                </Button>
              </>
            )}
            <Button size="sm" variant={pickedIds.length ? "outline" : "default"} onClick={() => setConfirmAll(true)}>
              Approve all {waiting.length}
            </Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        variant="default"
        title={`Approve all ${waiting.length} sessions?`}
        description="Each one is marked Approved in the Sessions tab. Approved, billable sessions go on the next Sunday invoice and Monday payroll."
        confirmLabel="Approve all"
        onConfirm={() => {
          approve(waiting.map((s) => s.id));
          setConfirmAll(false);
        }}
      />
      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={showReview ? waiting : sessions}
          rowKey={(s) => s.id}
          onRowClick={setEditing}
          searchPlaceholder="Search sessions…"
          filters={[
            { id: "review", label: "Review", value: (s) => s.review_status },
            { id: "attendance", label: "Attendance", value: (s) => s.attendance_status },
            { id: "billing", label: "Billing", value: (s) => s.billing_status },
            { id: "tutor", label: "Tutor", value: (s) => names.tutor(s.tutor_id) },
            {
              id: "linked",
              label: "Assignment",
              value: (s) => (s.assignment_id ? "linked" : "not_linked"),
              options: [
                ["linked", "Linked"],
                ["not_linked", "Not linked"],
              ],
            },
          ]}
          emptyTitle="No sessions"
          emptyDescription="Sessions arrive from the tutors' session log form."
        />
      )}
      {editing && (
        <FormDialog
          title={`${formatDate(editing.session_date)} · ${names.tutor(editing.tutor_id)}`}
          description={editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          onSubmit={(fd) => {
            updateSession(editing.id, readForm(fd, ["actual_minutes"]) as Partial<Session>);
            setEditing(null);
          }}
        >
          <SelectField
            name="assignment_id"
            label="Assignment"
            allowEmpty
            defaultValue={editing.assignment_id}
            options={names.assignmentOptions}
          />
          <div className="grid grid-cols-2 gap-3">
            <SelectField name="attendance_status" label="Attendance" allowEmpty defaultValue={editing.attendance_status} options={ATTENDANCE_STATUSES} />
            <TextField name="actual_minutes" label="Minutes" type="number" defaultValue={editing.actual_minutes} />
            <SelectField name="review_status" label="Review" allowEmpty defaultValue={editing.review_status} options={REVIEW_STATUSES} />
            <SelectField name="billing_status" label="Billing" allowEmpty defaultValue={editing.billing_status} options={BILLING_STATUSES} />
          </div>
          {editing.session_notes && (
            <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">{editing.session_notes}</p>
          )}
          <TextField name="notes" label="Office notes" defaultValue={editing.notes} />
        </FormDialog>
      )}
    </div>
  );
}

type Est = { value: number; estimate: boolean } | null;

/** Sessions are billed and paid as at least this many minutes (Settings: MinimumBillableMinutes). */
const MIN_BILLED_MINUTES = 60;

const needsReview = (s: Session) => s.review_status === "needs_review" || s.review_status === "pending_review";

function Amount({ a }: { a: Est }) {
  if (!a) return <span className="text-muted-foreground">—</span>;
  return (
    <span
      className="whitespace-nowrap tabular-nums"
      title={a.estimate ? "Expected from the assignment's rate. It's recorded when the session is invoiced or paid." : undefined}
    >
      {formatCurrency(a.value)}
      {a.estimate && <span className="ml-1 text-[11px] text-muted-foreground">est.</span>}
    </span>
  );
}
