"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency, yoyGrowth, formatPercent } from "@/lib/formatters";

export interface AnnualBarChartDatum {
  year: number;
  value: number | undefined;
}

export interface AnnualBarChartProps {
  data: AnnualBarChartDatum[];
  label: string; // 툴팁/접근성용 (예: "매출액")
  color?: string; // 막대 색상
  currency?: string;
  valueFormatter?: (v: number | undefined) => string;
  height?: number;
}

interface TooltipPayload {
  payload: AnnualBarChartDatum & { prev?: number };
}

interface TooltipProps {
  active?: boolean;
  payload?: TooltipPayload[];
}

export function AnnualBarChart({
  data,
  label,
  color = "var(--color-accent)",
  currency = "KRW",
  valueFormatter,
  height = 240,
}: AnnualBarChartProps) {
  const format = valueFormatter ?? ((v) => formatCurrency(v, currency));

  const enriched = data.map((d, i) => ({
    ...d,
    prev: i > 0 ? data[i - 1].value : undefined,
  }));

  // 데이터 없는 연도는 0으로 두되 색을 흐리게 (단순화 위해 그냥 0 막대 안 그림 — undefined→null)
  const display = enriched.map((d) => ({
    ...d,
    value: d.value ?? null,
  }));

  const TooltipBody = ({ active, payload }: TooltipProps) => {
    if (!active || !payload || payload.length === 0) return null;
    const p = payload[0].payload;
    const growth = yoyGrowth(p.value ?? undefined, p.prev);
    return (
      <div className="rounded-md border border-border bg-canvas px-3 py-2 text-xs shadow-md">
        <div className="font-bold mb-1">{p.year}</div>
        <div className="text-text-secondary">
          {label}:{" "}
          <span className="text-text-primary font-bold">
            {format(p.value ?? undefined)}
          </span>
        </div>
        {growth !== undefined && (
          <div className="text-text-secondary">
            YoY:{" "}
            <span
              className={
                growth >= 0 ? "text-accent font-bold" : "text-negative font-bold"
              }
            >
              {growth >= 0 ? "+" : ""}
              {formatPercent(growth)}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={display}
        margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
      >
        <CartesianGrid
          stroke="var(--color-border)"
          strokeDasharray="3 3"
          vertical={false}
        />
        <XAxis
          dataKey="year"
          stroke="var(--color-text-secondary)"
          fontSize={12}
          tickLine={false}
          axisLine={{ stroke: "var(--color-border)" }}
        />
        <YAxis
          stroke="var(--color-text-secondary)"
          fontSize={11}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v: number) => format(v)}
          width={70}
        />
        <Tooltip
          content={<TooltipBody />}
          cursor={{ fill: "var(--color-canvas)" }}
        />
        <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
