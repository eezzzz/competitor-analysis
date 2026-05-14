import type { FinancialStatement } from "@/lib/data-sources/types";
import type { MarketSnapshot } from "@/lib/market-data/types";
import { calculateEV, type EVComponents } from "./ev-calculator";

export interface ValuationMultiples {
  // 가치 지표
  enterpriseValue: number;
  marketCap: number;
  evComponents: EVComponents;

  // Multiples
  evToEbitda: number | null; // EV / EBITDA
  evToSales: number | null; // EV / Sales
  per: number | null; // Price / EPS
  pbr: number | null; // Price / BVPS

  // 기초 계산값
  eps: number | null;
  bvps: number | null;

  // 메타
  asOfDate: string;
  currency: string;
  warnings: string[];
}

function safeRatio(
  numerator: number | undefined,
  denominator: number | undefined | null,
): number | null {
  if (
    numerator === undefined ||
    denominator === undefined ||
    denominator === null ||
    denominator === 0 ||
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator)
  ) {
    return null;
  }
  return numerator / denominator;
}

export function calculateMultiples(params: {
  marketSnapshot: MarketSnapshot;
  financial: FinancialStatement;
}): ValuationMultiples {
  const { marketSnapshot, financial } = params;
  const warnings: string[] = [];

  const ev = calculateEV({
    marketCap: marketSnapshot.marketCap,
    marketCapCurrency: marketSnapshot.currency,
    financial,
  });

  const evToEbitda = safeRatio(ev.enterpriseValue, financial.ebitda);
  if (evToEbitda === null) warnings.push("EBITDA 없음/0 — EV/EBITDA 계산 불가");

  const evToSales = safeRatio(ev.enterpriseValue, financial.revenue);
  if (evToSales === null) warnings.push("매출 없음/0 — EV/Sales 계산 불가");

  const shares = marketSnapshot.sharesOutstanding;

  const eps =
    financial.netIncome !== undefined && shares > 0
      ? financial.netIncome / shares
      : null;
  const bvps =
    financial.totalEquity !== undefined && shares > 0
      ? financial.totalEquity / shares
      : null;

  const per = safeRatio(marketSnapshot.currentPrice, eps);
  if (per === null) warnings.push("순이익 없음/음수 — PER 계산 불가");

  const pbr = safeRatio(marketSnapshot.currentPrice, bvps);
  if (pbr === null) warnings.push("자본총계 없음/0 — PBR 계산 불가");

  return {
    enterpriseValue: ev.enterpriseValue,
    marketCap: ev.marketCap,
    evComponents: ev,
    evToEbitda,
    evToSales,
    per,
    pbr,
    eps,
    bvps,
    asOfDate: marketSnapshot.fetchedAt,
    currency: marketSnapshot.currency,
    warnings: [...ev.warnings, ...warnings],
  };
}
