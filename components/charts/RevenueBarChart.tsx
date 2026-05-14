"use client";

import type { FinancialStatement } from "@/lib/data-sources/types";
import { AnnualBarChart } from "./AnnualBarChart";

export function RevenueBarChart({
  data,
  currency = "KRW",
}: {
  data: FinancialStatement[];
  currency?: string;
}) {
  const chartData = data
    .slice()
    .sort((a, b) => a.fiscalYear - b.fiscalYear)
    .map((f) => ({ year: f.fiscalYear, value: f.revenue }));

  const allEmpty = chartData.every((d) => d.value === undefined);
  if (allEmpty) {
    return (
      <div className="text-center text-text-secondary py-12 text-sm">
        매출 데이터가 없습니다.
      </div>
    );
  }

  return (
    <AnnualBarChart data={chartData} label="매출액" currency={currency} />
  );
}
