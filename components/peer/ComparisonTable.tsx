"use client";

import { Fragment } from "react";
import type { Company, FinancialStatement } from "@/lib/data-sources/types";
import type { ValuationResponse } from "@/lib/types/valuation-api";
import { formatCurrency, ratio, yoyGrowth } from "@/lib/formatters";
import { Skeleton } from "@/components/ui/Skeleton";
import { ValueChainTagBadges } from "@/components/tags/ValueChainTagBadges";

export type LoadState = "queued" | "loading" | "loaded" | "error";

export interface CompanyEntry {
  company: Company;
  state: LoadState;
  data?: ValuationResponse;
  error?: string;
}

interface Props {
  entries: CompanyEntry[]; // 표시 순서대로
  selfCompanyId?: string | null;
}

type Format = "currency" | "percent" | "multiple" | "text";

interface RowDef {
  label: string;
  format: Format;
  emphasis?: boolean;
  getter: (e: CompanyEntry) => number | string | undefined | null;
}

interface RowGroup {
  title: string;
  rows: RowDef[];
}

// 최신 연도의 재무제표 (revenue 있는 것 우선, 없으면 totalAssets 기준)
function latestFs(data?: ValuationResponse): FinancialStatement | undefined {
  if (!data?.financials || data.financials.length === 0) return undefined;
  const sorted = data.financials.slice().sort((a, b) => b.fiscalYear - a.fiscalYear);
  return (
    sorted.find((f) => f.revenue !== undefined) ??
    sorted.find((f) => f.totalAssets !== undefined) ??
    sorted[0]
  );
}

function secondLatestFs(data?: ValuationResponse): FinancialStatement | undefined {
  if (!data?.financials) return undefined;
  const sorted = data.financials
    .filter((f) => f.revenue !== undefined)
    .slice()
    .sort((a, b) => b.fiscalYear - a.fiscalYear);
  return sorted[1];
}

// 매출 5년 CAGR (혹은 사용 가능한 가장 긴 기간)
function revenueCagr(data?: ValuationResponse): number | undefined {
  if (!data?.financials) return undefined;
  const sorted = data.financials
    .filter((f) => f.revenue !== undefined && f.revenue > 0)
    .slice()
    .sort((a, b) => a.fiscalYear - b.fiscalYear);
  if (sorted.length < 2) return undefined;
  const start = sorted[0].revenue!;
  const end = sorted[sorted.length - 1].revenue!;
  const years = sorted[sorted.length - 1].fiscalYear - sorted[0].fiscalYear;
  if (start <= 0 || years <= 0) return undefined;
  return (Math.pow(end / start, 1 / years) - 1) * 100;
}

function netDebtToEbitda(data?: ValuationResponse): number | undefined {
  if (!data) return undefined;
  const ev = data.multiples.current.evComponents;
  const ebitda = latestFs(data)?.ebitda;
  if (ebitda === undefined || ebitda === 0) return undefined;
  const netDebt = ev.totalDebt - ev.cash - ev.shortTermInvestments;
  return netDebt / ebitda;
}

const GROUPS: RowGroup[] = [
  {
    title: "기본 정보",
    rows: [
      {
        label: "시가총액",
        format: "currency",
        emphasis: true,
        getter: (e) => e.data?.snapshot.marketCap,
      },
      {
        label: "통화",
        format: "text",
        getter: (e) => e.data?.snapshot.currency ?? e.company.currency,
      },
    ],
  },
  {
    title: "매출 & 성장",
    rows: [
      {
        label: "매출 (최근)",
        format: "currency",
        emphasis: true,
        getter: (e) => latestFs(e.data)?.revenue,
      },
      {
        label: "매출 성장률 YoY",
        format: "percent",
        getter: (e) =>
          yoyGrowth(latestFs(e.data)?.revenue, secondLatestFs(e.data)?.revenue),
      },
      {
        label: "매출 5년 CAGR",
        format: "percent",
        getter: (e) => revenueCagr(e.data),
      },
    ],
  },
  {
    title: "수익성",
    rows: [
      {
        label: "영업이익",
        format: "currency",
        emphasis: true,
        getter: (e) => latestFs(e.data)?.operatingIncome,
      },
      {
        label: "영업이익률",
        format: "percent",
        getter: (e) => {
          const fs = latestFs(e.data);
          return ratio(fs?.operatingIncome, fs?.revenue);
        },
      },
      {
        label: "EBITDA",
        format: "currency",
        getter: (e) => latestFs(e.data)?.ebitda,
      },
      {
        label: "EBITDA 마진",
        format: "percent",
        getter: (e) => {
          const fs = latestFs(e.data);
          return ratio(fs?.ebitda, fs?.revenue);
        },
      },
      {
        label: "순이익",
        format: "currency",
        getter: (e) => latestFs(e.data)?.netIncome,
      },
      {
        label: "순이익률",
        format: "percent",
        getter: (e) => {
          const fs = latestFs(e.data);
          return ratio(fs?.netIncome, fs?.revenue);
        },
      },
    ],
  },
  {
    title: "재무 건전성",
    rows: [
      {
        label: "총자산",
        format: "currency",
        getter: (e) => latestFs(e.data)?.totalAssets,
      },
      {
        label: "총부채",
        format: "currency",
        getter: (e) => latestFs(e.data)?.totalLiabilities,
      },
      {
        label: "자본",
        format: "currency",
        getter: (e) => latestFs(e.data)?.totalEquity,
      },
      {
        label: "부채비율",
        format: "percent",
        getter: (e) => {
          const fs = latestFs(e.data);
          return ratio(fs?.totalLiabilities, fs?.totalEquity);
        },
      },
      {
        label: "순부채/EBITDA",
        format: "multiple",
        getter: (e) => netDebtToEbitda(e.data),
      },
    ],
  },
  {
    title: "현금흐름",
    rows: [
      {
        label: "영업활동 현금흐름",
        format: "currency",
        getter: (e) => latestFs(e.data)?.operatingCashFlow,
      },
      {
        label: "CapEx",
        format: "currency",
        getter: (e) => latestFs(e.data)?.capex,
      },
      {
        label: "Free Cash Flow",
        format: "currency",
        emphasis: true,
        getter: (e) => latestFs(e.data)?.freeCashFlow,
      },
    ],
  },
  {
    title: "상대가치",
    rows: [
      {
        label: "EV",
        format: "currency",
        getter: (e) => e.data?.multiples.current.enterpriseValue,
      },
      {
        label: "EV/EBITDA",
        format: "multiple",
        emphasis: true,
        getter: (e) => e.data?.multiples.current.evToEbitda ?? undefined,
      },
      {
        label: "EV/Sales",
        format: "multiple",
        getter: (e) => e.data?.multiples.current.evToSales ?? undefined,
      },
      {
        label: "PER",
        format: "multiple",
        emphasis: true,
        getter: (e) => e.data?.multiples.current.per ?? undefined,
      },
      {
        label: "PBR",
        format: "multiple",
        getter: (e) => e.data?.multiples.current.pbr ?? undefined,
      },
    ],
  },
];

function formatValue(
  value: number | string | undefined | null,
  format: Format,
  currency: string,
): { text: string; negative: boolean; missing: boolean } {
  if (value === undefined || value === null) {
    return { text: "—", negative: false, missing: true };
  }
  if (typeof value === "string") {
    return { text: value, negative: false, missing: false };
  }
  if (!Number.isFinite(value)) {
    return { text: "—", negative: false, missing: true };
  }
  if (format === "percent") {
    return { text: `${value.toFixed(1)}%`, negative: value < 0, missing: false };
  }
  if (format === "multiple") {
    return { text: `${value.toFixed(2)}x`, negative: value < 0, missing: false };
  }
  if (format === "currency") {
    return {
      text: formatCurrency(value, currency),
      negative: value < 0,
      missing: false,
    };
  }
  return { text: String(value), negative: false, missing: false };
}

export function ComparisonTable({ entries, selfCompanyId }: Props) {
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-8 text-center text-text-secondary">
        비교할 회사를 추가하세요
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-surface overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b border-border bg-canvas">
            <th className="sticky left-0 z-10 bg-canvas text-left px-4 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider min-w-[180px] border-r border-border">
              항목
            </th>
            {entries.map((e) => {
              const isSelf = e.company.id === selfCompanyId;
              return (
                <th
                  key={e.company.id}
                  className={`text-right px-4 py-3 font-bold text-xs whitespace-nowrap min-w-[140px] ${
                    isSelf
                      ? "bg-positive/15 text-text-primary"
                      : "text-text-secondary"
                  }`}
                >
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="truncate max-w-[140px]">{e.company.name}</span>
                    {isSelf && (
                      <span className="text-[10px] text-accent">⭐ 자사</span>
                    )}
                    <div className="flex justify-end max-w-[140px]">
                      <ValueChainTagBadges companyId={e.company.id} size="xs" />
                    </div>
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {GROUPS.map((group) => (
            <Fragment key={group.title}>
              <tr className="bg-canvas/60">
                <td
                  colSpan={entries.length + 1}
                  className="sticky left-0 z-10 bg-canvas/95 px-4 py-2 text-xs font-bold uppercase tracking-wider text-text-primary border-t border-border"
                >
                  {group.title}
                </td>
              </tr>
              {group.rows.map((row) => (
                <tr
                  key={`${group.title}-${row.label}`}
                  className="border-t border-border hover:bg-canvas/40 transition-colors"
                >
                  <td
                    className={`sticky left-0 z-10 bg-surface px-4 py-2 border-r border-border ${
                      row.emphasis ? "font-bold" : "text-text-primary"
                    }`}
                  >
                    {row.label}
                  </td>
                  {entries.map((e) => {
                    const isSelf = e.company.id === selfCompanyId;
                    const cellBg = isSelf ? "bg-positive/10" : "";
                    if (e.state === "loading" || e.state === "queued") {
                      return (
                        <td
                          key={e.company.id}
                          className={`px-4 py-2 text-right ${cellBg}`}
                        >
                          <Skeleton
                            className="w-16 h-3"
                            muted={e.state === "queued"}
                          />
                        </td>
                      );
                    }
                    if (e.state === "error") {
                      return (
                        <td
                          key={e.company.id}
                          className={`px-4 py-2 text-right text-negative ${cellBg}`}
                          title={e.error}
                        >
                          ⚠
                        </td>
                      );
                    }
                    const currency =
                      e.data?.snapshot.currency ?? e.company.currency ?? "KRW";
                    const raw = row.getter(e);
                    const { text, negative, missing } = formatValue(
                      raw,
                      row.format,
                      currency,
                    );
                    return (
                      <td
                        key={e.company.id}
                        className={`px-4 py-2 text-right font-mono tabular-nums ${cellBg} ${
                          negative ? "text-negative" : "text-text-primary"
                        } ${row.emphasis ? "font-bold" : ""}`}
                        title={missing ? "데이터 누락" : undefined}
                      >
                        {missing ? (
                          <span className="text-text-secondary">
                            — <span className="text-xs">⚠</span>
                          </span>
                        ) : (
                          text
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
