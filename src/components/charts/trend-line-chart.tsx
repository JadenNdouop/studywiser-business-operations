"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  AXIS_PROPS,
  CHART_COLORS,
  ChartTooltip,
  GRID_STROKE,
  type ChartSeries,
} from "./chart-primitives";
import { ResponsiveChart } from "./responsive-chart";

interface TrendLineChartProps {
  data: Array<Record<string, string | number>>;
  xKey: string;
  series: ChartSeries[];
  height?: number;
  valueFormatter?: (value: number | string) => string;
  /** Makes each point clickable: called with the series and the month's data. */
  onPointClick?: (seriesKey: string, datum: Record<string, string | number>) => void;
}

type DotProps = { cx?: number; cy?: number; index?: number; payload?: Record<string, string | number> };

/** Multi-series line chart for trends over time (e.g. revenue by month). */
export function TrendLineChart({
  data,
  xKey,
  series,
  height = 260,
  valueFormatter,
  onPointClick,
}: TrendLineChartProps) {
  // A clickable dot: a visible point plus a larger invisible ring so it is easy to hit.
  const clickDot = (key: string, color: string, r: number) =>
    function ClickDot({ cx, cy, index, payload }: DotProps) {
      if (cx == null || cy == null || !payload) return <g key={`${key}-${index}`} />;
      return (
        <g
          key={`${key}-${index}`}
          style={{ cursor: "pointer" }}
          onClick={() => onPointClick?.(key, payload)}
        >
          <circle cx={cx} cy={cy} r={12} fill="transparent" />
          <circle cx={cx} cy={cy} r={r} fill={color} stroke="var(--background)" strokeWidth={2} />
        </g>
      );
    };
  return (
    <ResponsiveChart height={height}>
      {({ width, height: h }) => (
        <LineChart
          width={width}
          height={h}
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke={GRID_STROKE} />
          <XAxis dataKey={xKey} {...AXIS_PROPS} axisLine={false} dy={8} />
          <YAxis
            {...AXIS_PROPS}
            axisLine={false}
            width={48}
            tickFormatter={valueFormatter}
          />
          <Tooltip
            cursor={{ stroke: "var(--border)" }}
            content={<ChartTooltip valueFormatter={valueFormatter} />}
          />
          {series.map((s, i) => {
            const color = s.color ?? CHART_COLORS[i % CHART_COLORS.length];
            return (
              <Line
                key={s.key}
                type="linear"
                dataKey={s.key}
                name={s.label}
                stroke={color}
                strokeWidth={2}
                dot={onPointClick ? clickDot(s.key, color, 3) : false}
                activeDot={onPointClick ? clickDot(s.key, color, 5) : { r: 4 }}
              />
            );
          })}
        </LineChart>
      )}
    </ResponsiveChart>
  );
}
