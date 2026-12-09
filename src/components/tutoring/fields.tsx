"use client";

/** Small form controls for the tutoring edit dialogs (plain FormData). */

import { ChevronDown } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getStatusMeta } from "@/lib/status";

export function TextField({
  name,
  label,
  defaultValue,
  type = "text",
  step,
}: {
  name: string;
  label: string;
  defaultValue?: string | number;
  type?: string;
  step?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} step={step} defaultValue={defaultValue ?? ""} />
    </div>
  );
}

export function SelectField({
  name,
  label,
  defaultValue,
  options,
  allowEmpty = false,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  /** values, or [value, label] pairs */
  options: (string | [string, string])[];
  allowEmpty?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <div className="relative">
      <select
        id={name}
        name={name}
        defaultValue={defaultValue ?? ""}
        className="flex h-9 w-full cursor-pointer appearance-none rounded-md border border-input bg-transparent py-1 pl-3 pr-10 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        {allowEmpty && <option value="">—</option>}
        {options.map((o) => {
          const [value, text] = Array.isArray(o) ? o : [o, getStatusMeta(o).label];
          return (
            <option key={value} value={value}>
              {text}
            </option>
          );
        })}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      </div>
    </div>
  );
}

/** FormData → patch: empty strings become undefined-free blanks, numbers parsed. */
export function readForm(fd: FormData, numeric: string[] = []): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  fd.forEach((v, k) => {
    const s = String(v).trim();
    out[k] = numeric.includes(k) && s !== "" ? Number(s) : s;
  });
  return out;
}

export const money = (n?: number) =>
  n === undefined || n === null ? "—" : `$${n.toFixed(2).replace(/\.00$/, "")}`;
