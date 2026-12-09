import { Badge } from "@/components/ui/badge";
import type { Payment } from "@/lib/finance/types";
import { formatCurrency } from "@/lib/utils";

/**
 * How strongly each kind of proof shows the money really arrived.
 * "bank": the bank itself says so. "partial": matched to a bank record by
 * amount and date only. "none": someone's word, no bank record yet.
 */
const STRENGTH: Record<string, "bank" | "partial" | "none"> = {
  "Bank Alert": "bank",
  "Bank Statement": "bank",
  "Owner Transfer": "partial",
  "Invoice Email": "none",
  "Owner Confirmed": "none",
  "Manual Entry": "none",
};

export function proofStrength(value?: string): "bank" | "partial" | "none" {
  return (value && STRENGTH[value]) || "none";
}

export function VerifiedByBadge({ value }: { value?: string }) {
  const strength = proofStrength(value);
  const variant = strength === "bank" ? "success" : strength === "partial" ? "warning" : "muted";
  return <Badge variant={variant}>{value || "Not set"}</Badge>;
}

/** One line under the KPIs: how much of the period's payments the bank backs. */
export function PaymentProofSummary({ payments }: { payments: Payment[] }) {
  if (payments.length === 0) return null;
  const sum = { bank: 0, partial: 0, none: 0 };
  for (const p of payments) sum[proofStrength(p.verified_by)] += p.amount;
  const total = sum.bank + sum.partial + sum.none;
  return (
    <p className="text-sm text-muted-foreground">
      This month&apos;s payments ({formatCurrency(total)}):{" "}
      <span className="font-medium text-success">{formatCurrency(sum.bank)} backed by the bank</span>
      {sum.partial > 0 && (
        <>
          {" · "}
          <span className="font-medium text-warning">
            {formatCurrency(sum.partial)} matched to your own transfers
          </span>
        </>
      )}
      {sum.none > 0 && (
        <>
          {" · "}
          <span className="font-medium text-foreground">
            {formatCurrency(sum.none)} not yet verified
          </span>
        </>
      )}
    </p>
  );
}
