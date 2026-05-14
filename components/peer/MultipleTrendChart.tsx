"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CompanyEntry } from "./ComparisonTable";
import {
  MULTIPLE_TAB_LABELS,
  type MultipleKey,
} from "@/lib/types/valuation-api";
import { colorForIndex } from "@/lib/peer-colors";

interface Props {
  entries: CompanyEntry[];
  selfCompanyId?: string | null;
  activeTab: MultipleKey;
  onTabChange: (tab: MultipleKey) => void;
}

const TABS: MultipleKey[] = ["evToEbitda", "evToSales", "per", "pbr"];

interface ChartPoint {
  year: number;
  [companyName: string]: number | null;
}

interface CompanyMeta {
  id: string;
  name: string;
  color: string;
  isSelf: boolean;
  hasData: boolean; // 활성 탭에서 데이터가 1개 이상 있는지
}

function buildChartData(
  entries: CompanyEntry[],
  metricKey: MultipleKey,
): { data: ChartPoint[]; metas: CompanyMeta[] } {
  // 모든 연도 수집
  const yearSet = new Set<number>();
  for (const e of entries) {
    const hist = e.data?.multiples.historical ?? [];
    for (const h of hist) yearSet.add(h.year);
  }
  const years = Array.from(yearSet).sort((a, b) => a - b);

  const metas: CompanyMeta[] = entries.map((e, i) => ({
    id: e.company.id,
    name: e.company.name,
    color: colorForIndex(i),
    isSelf: false, // caller가 set
    hasData: (e.data?.multiples.historical ?? []).some((h) => {
      const v = h[metricKey];
      return v !== null && v !== undefined && Number.isFinite(v);
    }),
  }));

  const data: ChartPoint[] = years.map((year) => {
    const row: ChartPoint = { year };
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const point = (e.data?.multiples.historical ?? []).find(
        (h) => h.year === year,
      );
      const v = point?.[metricKey] ?? null;
      row[metas[i].name] =
        v !== null && v !== undefined && Number.isFinite(v) ? v : null;
    }
    return row;
  });

  return { data, metas };
}

interface TooltipRow {
  dataKey?: string;
  value?: number | null;
  color?: string;
}

interface TooltipProps {
  active?: boolean;
  payload?: TooltipRow[];
  label?: number | string;
}

function CustomTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const valid = payload.filter(
    (p) => p.value !== null && p.value !== undefined && Number.isFinite(p.value),
  );
  if (valid.length === 0) return null;
  return (
    <div className="rounded-md border border-border bg-canvas px-3 py-2 text-xs shadow-md min-w-[160px]">
      <div className="font-bold mb-1.5">{label}</div>
      {valid
        .slice()
        .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
        .map((p, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-3 py-0.5"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="inline-block w-2 h-2 rounded-sm shrink-0"
                style={{ backgroundColor: p.color }}
              />
              <span className="truncate max-w-[120px]">{p.dataKey}</span>
            </div>
            <span className="font-bold tabular-nums">
              {(p.value ?? 0).toFixed(2)}x
            </span>
          </div>
        ))}
    </div>
  );
}

export function MultipleTrendChart({
  entries,
  selfCompanyId,
  activeTab,
  onTabChange,
}: Props) {
  const { data, metas } = useMemo(() => {
    const built = buildChartData(entries, activeTab);
    return {
      data: built.data,
      metas: built.metas.map((m) => ({
        ...m,
        isSelf: m.id === selfCompanyId,
      })),
    };
  }, [entries, activeTab, selfCompanyId]);

  const noData = entries.length === 0 || metas.every((m) => !m.hasData);

  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex items-center gap-1 px-3 pt-3 border-b border-border">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => onTabChange(tab)}
            className={`px-4 py-2 text-sm font-bold transition-colors rounded-t-md ${
              activeTab === tab
                ? "bg-canvas text-accent border-b-2 border-accent -mb-px"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {MULTIPLE_TAB_LABELS[tab]}
          </button>
        ))}
      </div>

      <div className="p-4">
        {noData ? (
          <div className="h-72 flex items-center justify-center text-text-secondary text-sm">
            {entries.length === 0
              ? "비교할 회사를 추가하세요"
              : `${MULTIPLE_TAB_LABELS[activeTab]} 데이터가 있는 회사가 없습니다`}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={320}>
            <LineChart
              data={data}
              margin={{ top: 8, right: 24, left: 4, bottom: 0 }}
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
                tickFormatter={(v: number) => `${v.toFixed(1)}x`}
                width={56}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend
                wrapperStyle={{ fontSize: 12 }}
                formatter={(value: string) => {
                  const m = metas.find((mm) => mm.name === value);
                  if (!m) return value;
                  const parts = [value];
                  if (m.isSelf) parts.push("⭐");
                  if (!m.hasData) parts.push("(N/A)");
                  return parts.join(" ");
                }}
              />
              {metas
                .filter((m) => m.hasData)
                .map((m) => (
                  <Line
                    key={m.id}
                    type="monotone"
                    dataKey={m.name}
                    stroke={m.color}
                    strokeWidth={m.isSelf ? 3 : 2}
                    dot={{ r: 3, fill: m.color }}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
