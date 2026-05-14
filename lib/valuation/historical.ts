import type { FinancialStatement } from "@/lib/data-sources/types";
import type { HistoricalPrice, MarketSnapshot } from "@/lib/market-data/types";
import { calculateEV } from "./ev-calculator";

export interface HistoricalMultiples {
  year: number;
  date: string; // 사용한 주가 기준일 (보통 사업연도 말 = 12-31)

  marketCap: number;
  enterpriseValue: number;

  evToEbitda: number | null;
  evToSales: number | null;
  per: number | null;
  pbr: number | null;

  currency: string;
}

interface Params {
  years: number[];
  financials: FinancialStatement[];
  historicalPrices: HistoricalPrice[];
  snapshot: MarketSnapshot; // 발행주식수 fallback (현재값을 시계열에 적용 — 단순화)
}

function nearestPrice(
  prices: HistoricalPrice[],
  targetDate: string,
): HistoricalPrice | null {
  // YYYY-MM-DD 문자열 비교 — 동일/직전 가장 가까운 영업일
  if (prices.length === 0) return null;
  let best: HistoricalPrice | null = null;
  for (const p of prices) {
    if (p.date <= targetDate) {
      if (!best || p.date > best.date) best = p;
    }
  }
  // 시계열 시작 이전이면 가장 빠른 데이터로 fallback
  if (!best) {
    return prices.slice().sort((a, b) => a.date.localeCompare(b.date))[0];
  }
  return best;
}

function safeRatio(a: number | undefined, b: number | undefined | null) {
  if (
    a === undefined ||
    b === undefined ||
    b === null ||
    b === 0 ||
    !Number.isFinite(a) ||
    !Number.isFinite(b)
  ) {
    return null;
  }
  return a / b;
}

export function getHistoricalMultiples(params: Params): HistoricalMultiples[] {
  const { years, financials, historicalPrices, snapshot } = params;
  const shares = snapshot.sharesOutstanding;
  const currency = snapshot.currency;

  return years
    .map((year): HistoricalMultiples | null => {
      const fs = financials.find((f) => f.fiscalYear === year);
      if (!fs) return null;

      const targetDate = `${year}-12-31`;
      const price = nearestPrice(historicalPrices, targetDate);
      if (!price) return null;

      // 단순화: 발행주식수는 현재값 사용. 액면분할/유증 등 자본조정은 미반영 (warning은 호출측)
      const marketCap = price.closePrice * shares;

      let enterpriseValue = marketCap;
      try {
        const ev = calculateEV({
          marketCap,
          marketCapCurrency: currency,
          financial: fs,
        });
        enterpriseValue = ev.enterpriseValue;
      } catch {
        // 통화 불일치 등 → 시총만으로 폴백
      }

      const eps =
        fs.netIncome !== undefined && shares > 0 ? fs.netIncome / shares : null;
      const bvps =
        fs.totalEquity !== undefined && shares > 0
          ? fs.totalEquity / shares
          : null;

      return {
        year,
        date: price.date,
        marketCap,
        enterpriseValue,
        evToEbitda: safeRatio(enterpriseValue, fs.ebitda),
        evToSales: safeRatio(enterpriseValue, fs.revenue),
        per: safeRatio(price.closePrice, eps),
        pbr: safeRatio(price.closePrice, bvps),
        currency,
      };
    })
    .filter((x): x is HistoricalMultiples => x !== null)
    .sort((a, b) => a.year - b.year);
}
