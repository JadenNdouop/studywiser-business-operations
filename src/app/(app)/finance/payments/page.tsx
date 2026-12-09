"use client";

import { useRouter } from "next/navigation";

import { PageHeader } from "@/components/page-header";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { LoadingState } from "@/components/states/loading-state";
import { useFinance } from "@/lib/finance/store";
import { useCrm } from "@/lib/crm/store";
import type { Payment } from "@/lib/finance/types";
import { humanizeStatus } from "@/lib/status";
import { formatCurrency } from "@/lib/utils";
import { VerifiedByBadge } from "@/components/finance/verified-by";

/** "2026-12-05" → "Dec 2026", for the Month filter. */
function monthOf(iso?: string): string | undefined {
  if (!iso) return undefined;
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", year: "numeric" });
}

export default function PaymentsPage() {
  const { ready, payments, getInvoice } = useFinance();
  const { getClient } = useCrm();
  const router = useRouter();

  const invNumber = (id: string) => getInvoice(id)?.invoice_number ?? "—";
  const clientName = (id: string) => getClient(id)?.family_name ?? "—";

  const columns: DataTableColumn<Payment>[] = [
    { id: "date", header: "Date", accessor: (p) => p.payment_date, sortable: true },
    {
      id: "invoice",
      header: "Invoice",
      accessor: (p) => invNumber(p.invoice_id),
      sortable: true,
      cell: (p) => (
        <span className="font-medium tabular-nums">{invNumber(p.invoice_id)}</span>
      ),
    },
    {
      id: "client",
      header: "Family",
      accessor: (p) => clientName(p.client_id),
    },
    {
      id: "method",
      header: "Method",
      accessor: (p) => (p.payment_method ? humanizeStatus(p.payment_method) : ""),
      cell: (p) => (p.payment_method ? humanizeStatus(p.payment_method) : "—"),
    },
    {
      id: "reference",
      header: "Reference",
      accessor: (p) => p.reference_number ?? "",
      cell: (p) => p.reference_number ?? "—",
    },
    {
      id: "verified",
      header: "Verified by",
      accessor: (p) => p.verified_by ?? "",
      sortable: true,
      cell: (p) => <VerifiedByBadge value={p.verified_by} />,
    },
    {
      id: "amount",
      header: "Amount",
      align: "right",
      accessor: (p) => p.amount,
      sortable: true,
      cell: (p) => formatCurrency(p.amount),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments"
        description="Every payment received against an invoice."
      />

      {!ready ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          data={payments}
          rowKey={(p) => p.id}
          filters={[
            { id: "verified", label: "Verified by", value: (p) => p.verified_by ?? "Not verified" },
            { id: "family", label: "Family", value: (p) => clientName(p.client_id) },
  { id: "method", label: "Method", value: (p) => p.payment_method },
            { id: "month", label: "Month", value: (p) => monthOf(p.payment_date) },
          ]}
          onRowClick={(p) => router.push(`/finance/invoices/${p.invoice_id}`)}
          searchPlaceholder="Search payments…"
          searchAccessor={(p) =>
            `${invNumber(p.invoice_id)} ${clientName(p.client_id)} ${p.reference_number ?? ""} ${p.verified_by ?? ""}`
          }
          emptyTitle="No payments yet"
          emptyDescription="Record a payment from an invoice to see it here."
        />
      )}
    </div>
  );
}
