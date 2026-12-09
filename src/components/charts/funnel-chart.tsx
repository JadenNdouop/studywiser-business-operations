"use client";

import { BarList, type BarListDatum } from "./bar-list";

/** Pipeline by stage, as a bar list (a drawn funnel misreads when stages are empty). */
export function FunnelChart({
  data,
  valueFormatter,
}: {
  data: BarListDatum[];
  valueFormatter?: (value: number) => string;
}) {
  return <BarList data={data} valueFormatter={valueFormatter} emptyText="No registrations yet." />;
}
