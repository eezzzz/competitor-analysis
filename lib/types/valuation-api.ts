import type { Company, FinancialStatement } from "@/lib/data-sources/types";
import type { MarketSnapshot } from "@/lib/market-data/types";
import type { ValuationMultiples } from "@/lib/valuation/multiples";
import type { HistoricalMultiples } from "@/lib/valuation/historical";

// /api/valuation/[id] 응답 전체
export interface ValuationResponse {
  company: Company;
  snapshot: MarketSnapshot;
  financials: FinancialStatement[];
  multiples: {
    current: ValuationMultiples;
    historical: HistoricalMultiples[];
  };
  warnings?: string[];
}

// 차트 탭 키
export type MultipleKey = "evToEbitda" | "evToSales" | "per" | "pbr";

export const MULTIPLE_TAB_LABELS: Record<MultipleKey, string> = {
  evToEbitda: "EV/EBITDA",
  evToSales: "EV/Sales",
  per: "PER",
  pbr: "PBR",
};
