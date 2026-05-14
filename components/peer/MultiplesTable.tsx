"use client";

import { useState } from "react";
import type { CompanyEntry } from "./ComparisonTable";
import {
  MULTIPLE_TAB_LABELS,
  type MultipleKey,
} from "@/lib/types/valuation-api";
import { Skeleton } from "@/components/ui/Skeleton";

interface Props {
  entries: CompanyEntry[];
  selfCompanyId?: string | null;
}

const METRICS: MultipleKey[] = ["evToEbitda", "evToSales", "per", "pbr"];

function formatMultiple(v: number | null | undefined): {
  text: string;
  negative: boolean;
  missing: boolean;
} {
  if (v === null || v === undefined || !Number.isFinite(v)) {
    return { text: "—", negative: false, missing: true };
  }
  return { text: `${v.toFixed(2)}x`, negative: v < 0, missing: false };
}

export function MultiplesTable({ entries, selfCompanyId }: Props) {
  const [active, setActive] = useState<MultipleKey>("evToEbitda");

  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-8 text-center text-text-secondary">
        비교할 회사를 추가하세요
      </div>
    );
  }

  // 모든 entries에서 등장한 연도 수집
  const yearSet = new Set<number>();
  for (const e of entries) {
    for (const h of e.data?.multiples.historical ?? []) yearSet.add(h.year);
  }
  const years = Array.from(yearSet).sort((a, b) => a - b);

  return (
    <div className="space-y-3">
      {/* 토글 그룹 */}
      <div className="inline-flex rounded-md border border-border overflow-hidden">
        {METRICS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setActive(m)}
            className={`px-4 py-2 text-sm font-bold transition-colors ${
              active === m
                ? "bg-accent text-canvas"
                : "bg-surface text-text-primary hover:bg-canvas"
            }`}
          >
            {MULTIPLE_TAB_LABELS[m]}
          </button>
        ))}
      </div>

      {/* 표 */}
      <div className="rounded-lg border border-border bg-surface overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-border bg-canvas">
              <th className="sticky left-0 z-10 bg-canvas text-left px-4 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider min-w-[160px] border-r border-border">
                회사
              </th>
              {years.map((y) => (
                <th
                  key={y}
                  className="px-3 py-3 text-right font-bold text-text-secondary text-xs uppercase tracking-wider min-w-[64px]"
                >
                  {y}
                </th>
              ))}
              <th className="px-3 py-3 text-right font-bold text-text-primary text-xs uppercase tracking-wider min-w-[72px] border-l border-border">
                최근
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const isSelf = e.company.id === selfCompanyId;
              const rowBg = isSelf ? "bg-positive/10" : "";
              const nameBg = isSelf ? "bg-positive/15" : "bg-surface";

              const isLoading = e.state === "loading" || e.state === "queued";
              const isError = e.state === "error";

              // 가장 최근 non-null 값 찾기 (current가 null이면 historical에서 가장 최근)
              let latest: number | null | undefined =
                e.data?.multiples.current[active];
              if (latest === null || latest === undefined) {
                const sorted = (e.data?.multiples.historical ?? [])
                  .slice()
                  .sort((a, b) => b.year - a.year);
                for (const h of sorted) {
                  const v = h[active];
                  if (v !== null && v !== undefined && Number.isFinite(v)) {
                    latest = v;
                    break;
                  }
                }
              }

              return (
                <tr
                  key={e.company.id}
                  className={`border-t border-border hover:bg-canvas/40 transition-colors ${rowBg}`}
                >
                  <td
                    className={`sticky left-0 z-10 ${nameBg} px-4 py-2 border-r border-border font-bold text-text-primary whitespace-nowrap`}
                  >
                    {e.company.name}
                    {isSelf && (
                      <span className="ml-1 text-xs text-accent">⭐</span>
                    )}
                  </td>

                  {/* 연도별 셀 */}
                  {years.map((y) => {
                    if (isLoading) {
                      return (
                        <td
                          key={`${e.company.id}-${y}`}
                          className="px-3 py-2 text-right"
                        >
                          <Skeleton
                            className="w-10 h-3"
                            muted={e.state === "queued"}
                          />
                        </td>
                      );
                    }
                    if (isError) {
                      return (
                        <td
                          key={`${e.company.id}-${y}`}
                          className="px-3 py-2 text-right text-negative"
                          title={e.error}
                        >
                          ⚠
                        </td>
                      );
                    }
                    const point = e.data?.multiples.historical.find(
                      (h) => h.year === y,
                    );
                    const { text, negative, missing } = formatMultiple(
                      point ? point[active] : null,
                    );
                    return (
                      <td
                        key={`${e.company.id}-${y}`}
                        className={`px-3 py-2 text-right font-mono tabular-nums text-xs ${
                          negative ? "text-negative" : "text-text-primary"
                        } ${missing ? "text-text-secondary" : ""}`}
                        title={missing ? "데이터 누락" : undefined}
                      >
                        {text}
                      </td>
                    );
                  })}

                  {/* "최근" 컬럼 */}
                  {(() => {
                    if (isLoading) {
                      return (
                        <td className="px-3 py-2 text-right border-l border-border">
                          <Skeleton
                            className="w-12 h-3"
                            muted={e.state === "queued"}
                          />
                        </td>
                      );
                    }
                    if (isError) {
                      return (
                        <td
                          className="px-3 py-2 text-right text-negative border-l border-border"
                          title={e.error}
                        >
                          ⚠
                        </td>
                      );
                    }
                    const { text, negative, missing } = formatMultiple(latest);
                    return (
                      <td
                        className={`px-3 py-2 text-right font-mono tabular-nums text-xs font-bold border-l border-border ${
                          negative ? "text-negative" : "text-text-primary"
                        } ${missing ? "text-text-secondary" : ""}`}
                        title={missing ? "데이터 누락" : undefined}
                      >
                        {text}
                      </td>
                    );
                  })()}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
