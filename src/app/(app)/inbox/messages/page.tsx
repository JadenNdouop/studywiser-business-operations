"use client";

import * as React from "react";

import { DataTable, type DataTableColumn } from "@/components/data-table";
import { FormDialog } from "@/components/form-dialog";
import { Detail, FilterChips, shortDate, when } from "@/components/office/detail";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/states/loading-state";
import { StatusBadge } from "@/components/status-badge";
import { SelectField, TextField } from "@/components/tutoring/fields";
import { useOffice } from "@/lib/office/store";
import { CONTACT_STATUSES, fullName, type ContactMessage } from "@/lib/office/types";

type View = "open" | "all";
const OPEN = new Set(["new_message", "follow_up_needed"]);

export default function MessagesPage() {
  const { ready, contacts, updateContact } = useOffice();
  const [view, setView] = React.useState<View>("open");
  const [editing, setEditing] = React.useState<ContactMessage | null>(null);
  const open = contacts.filter((c) => OPEN.has(c.status));
  const shown = view === "open" ? open : contacts;

  const columns: DataTableColumn<ContactMessage>[] = [
    {
      id: "from",
      header: "From",
      accessor: (c) => fullName(c),
      sortable: true,
      cell: (c) => (
        <div>
          <div className="font-medium">{fullName(c)}</div>
          <div className="text-xs text-muted-foreground">{c.category || c.email}</div>
        </div>
      ),
    },
    { id: "message", header: "Message", accessor: (c) => c.message ?? "", cell: (c) => <span className="line-clamp-2 max-w-xl text-muted-foreground">{c.message || "—"}</span> },
    { id: "submitted", header: "Received", accessor: (c) => c.submitted_at ?? "", sortable: true, cell: (c) => <span className="whitespace-nowrap">{shortDate(c.submitted_at)}</span> },
    { id: "status", header: "Status", accessor: (c) => c.status, sortable: true, cell: (c) => <StatusBadge status={c.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Messages" description="Messages from the website's Contact form (Contacts tab). Reply from Gmail, then mark them here." />
      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={shown}
          rowKey={(c) => c.id}
          filters={[{ id: "category", label: "About", value: (c) => c.category }]}
          onRowClick={setEditing}
          searchPlaceholder="Search messages…"
          toolbar={
            <FilterChips<View>
              value={view}
              onChange={setView}
              options={[
                ["open", "To answer", open.length],
                ["all", "All", contacts.length],
              ]}
            />
          }
          emptyTitle={view === "open" ? "Inbox zero" : "No messages yet"}
          emptyDescription="Website contact messages land here."
        />
      )}
      {editing && (
        <FormDialog
          title={fullName(editing)}
          description={editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          onSubmit={(fd) => {
            const status = String(fd.get("status") || editing.status);
            updateContact(editing.id, {
              status,
              notes: String(fd.get("notes") ?? ""),
              ...(status === "replied" && !editing.replied_at ? { replied_at: new Date().toISOString() } : {}),
            });
            setEditing(null);
          }}
        >
          <dl className="divide-y rounded-lg border px-3">
            <Detail label="Received">{when(editing.submitted_at)}</Detail>
            <Detail label="Contact">{[editing.email, editing.phone].filter(Boolean).join(" · ")}</Detail>
            <Detail label="About">{editing.category}</Detail>
            <Detail label="Message">{editing.message}</Detail>
          </dl>
          <SelectField name="status" label="Status" defaultValue={editing.status} options={CONTACT_STATUSES} />
          <TextField name="notes" label="Notes" defaultValue={editing.notes} />
        </FormDialog>
      )}
    </div>
  );
}
