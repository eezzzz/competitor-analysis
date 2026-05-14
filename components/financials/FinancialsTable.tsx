"use client";

import { Fragment } from "react";
import type { FinancialStatement } from "@/lib/data-sources/types";
import { formatCurrency, ratio, yoyGrowth } from "@/lib/formatters";

type ValueGetter = (
  fs: FinancialStatement,
  prev: FinancialStatement | undefined,
) => number | undefined;

interface Row {
  label: string;
  getter: ValueGetter;
  format: "currency" | "percent";
  emphasis?: boolean; // 합계/소계 같은 강조 행
}

interface RowGroup {
  title: string;
  rows: Row[];
}

const groups: RowGroup[] = [
  {
    title: "손익계산서",
    rows: [
      { label: "매출액", getter: (fs) => fs.revenue, format: "currency", emphasis: true },
      { label: "매출원가", getter: (fs) => fs.costOfSales, format: "currency" },
      { label: "매출총이익", getter: (fs) => fs.grossProfit, format: "currency" },
      { label: "판관비", getter: (fs) => fs.sga, format: "currency" },
      { label: "영업이익", getter: (fs) => fs.operatingIncome, format: "currency", emphasis: true },
      {
        label: "영업이익률",
        getter: (fs) => ratio(fs.operatingIncome, fs.revenue),
        format: "percent",
      },
      { label: "감가상각비", getter: (fs) => fs.depreciationAmortization, format: "currency" },
      { label: "EBITDA", getter: (fs) => fs.ebitda, format: "currency" },
      {
        label: "EBITDA 마진",
        getter: (fs) => ratio(fs.ebitda, fs.revenue),
        format: "percent",
      },
      { label: "순이익", getter: (fs) => fs.netIncome, format: "currency", emphasis: true },
      {
        label: "순이익률",
        getter: (fs) => ratio(fs.netIncome, fs.revenue),
        format: "percent",
      },
      {
        label: "매출성장률 YoY",
        getter: (fs, prev) => yoyGrowth(fs.revenue, prev?.revenue),
        format: "percent",
      },
    ],
  },
  {
    title: "재무상태표",
    rows: [
      { label: "자산총계", getter: (fs) => fs.totalAssets, format: "currency", emphasis: true },
      { label: "부채총계", getter: (fs) => fs.totalLiabilities, format: "currency" },
      { label: "자본총계", getter: (fs) => fs.totalEquity, format: "currency" },
      { label: "현금성자산", getter: (fs) => fs.cash, format: "currency" },
      { label: "총차입금", getter: (fs) => fs.totalDebt, format: "currency" },
    ],
  },
  {
    title: "현금흐름표",
    rows: [
      { label: "영업활동 현금흐름", getter: (fs) => fs.operatingCashFlow, format: "currency", emphasis: true },
      { label: "투자활동 현금흐름", getter: (fs) => fs.investingCashFlow, format: "currency" },
      { label: "재무활동 현금흐름", getter: (fs) => fs.financingCashFlow, format: "currency" },
      { label: "CapEx", getter: (fs) => fs.capex, format: "currency" },
      { label: "Free Cash Flow", getter: (fs) => fs.freeCashFlow, format: "currency", emphasis: true },
    ],
  },
];

function formatValue(
  value: number | undefined,
  format: Row["format"],
  currency: string,
): { text: string; negative: boolean } {
  if (value === undefined || !Number.isFinite(value)) {
    return { text: "—", negative: false };
  }
  if (format === "percent") {
    const text = `${value >= 0 ? "" : ""}${value.toFixed(1)}%`;
    return { text, negative: value < 0 };
  }
  return { text: formatCurrency(value, currency), negative: value < 0 };
}

export function FinancialsTable({
  data,
  currency = "KRW",
}: {
  data: FinancialStatement[];
  currency?: string;
}) {
  const sorted = data.slice().sort((a, b) => a.fiscalYear - b.fiscalYear);
  const years = sorted.map((d) => d.fiscalYear);

  if (sorted.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-8 text-center text-text-secondary">
        재무제표 데이터가 없습니다.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-surface overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-canvas">
            <th className="text-left px-4 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider w-48">
              항목
            </th>
            {years.map((y) => (
              <th
                key={y}
                className="text-right px-4 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider"
              >
                {y}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <Fragment key={group.title}>
              <tr className="bg-canvas/60">
                <td
                  colSpan={years.length + 1}
                  className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-text-primary border-t border-border"
                >
                  {group.title}
                </td>
              </tr>
              {group.rows.map((row) => (
                <tr
                  key={`${group.title}-${row.label}`}
                  className="border-t border-border hover:bg-canvas/50 transition-colors"
                >
                  <td
                    className={`px-4 py-2 ${
                      row.emphasis ? "font-bold" : "text-text-primary"
                    }`}
                  >
                    {row.label}
                  </td>
                  {sorted.map((fs, i) => {
                    const prev = i > 0 ? sorted[i - 1] : undefined;
                    const v = row.getter(fs, prev);
                    const { text, negative } = formatValue(
                      v,
                      row.format,
                      currency,
                    );
                    return (
                      <td
                        key={fs.fiscalYear}
                        className={`px-4 py-2 text-right font-mono tabular-nums ${
                          negative ? "text-negative" : "text-text-primary"
                        } ${row.emphasis ? "font-bold" : ""}`}
                      >
                        {text}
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
