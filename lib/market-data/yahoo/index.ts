import yahooFinance from "yahoo-finance2";
import { marketDataCache } from "../cache";
import type {
  HistoricalPrice,
  MarketDataAdapter,
  MarketSnapshot,
} from "../types";

// companyId 형식 예시:
//   "US-AAPL"        → "AAPL"
//   "JP-7203"        → "7203.T"
//   "GB-TSCO"        → "TSCO.L"
//   "AU-BHP"         → "BHP.AX"
//   "KR-005930"      → "005930.KS" (KOSPI)
// 정확한 KOSPI/KOSDAQ 구분은 추후 — KR은 기본 네이버 어댑터로 처리.
const COUNTRY_SUFFIX: Record<string, string> = {
  US: "",
  JP: ".T",
  GB: ".L",
  UK: ".L",
  AU: ".AX",
  KR: ".KS",
  HK: ".HK",
  CN: ".SS",
  DE: ".DE",
  FR: ".PA",
};

function tickerFromId(companyId: string): string | null {
  const m = companyId.match(/^([A-Z]{2})-(.+)$/);
  if (!m) return null;
  const [, country, rest] = m;
  if (rest.startsWith("CORP-")) return null;
  const suffix = COUNTRY_SUFFIX[country] ?? "";
  // 점이 이미 포함된 형태(예: 005930.KS)면 그대로
  if (rest.includes(".")) return rest;
  return `${rest}${suffix}`;
}

async function fetchSnapshot(
  companyId: string,
): Promise<MarketSnapshot | null> {
  const ticker = tickerFromId(companyId);
  if (!ticker) return null;

  try {
    const quote = (await yahooFinance.quote(ticker)) as
      | {
          regularMarketPrice?: number;
          postMarketPrice?: number;
          preMarketPrice?: number;
          sharesOutstanding?: number;
          currency?: string;
          marketCap?: number;
        }
      | null;
    if (!quote) return null;

    const currentPrice =
      quote.regularMarketPrice ?? quote.postMarketPrice ?? quote.preMarketPrice;
    const sharesOutstanding = quote.sharesOutstanding;
    const currency = quote.currency ?? "USD";

    if (currentPrice === undefined || sharesOutstanding === undefined) {
      return null;
    }

    const marketCap = quote.marketCap ?? currentPrice * sharesOutstanding;

    return {
      companyId,
      ticker,
      currentPrice,
      currency,
      sharesOutstanding,
      marketCap,
      fetchedAt: new Date().toISOString(),
      source: "Yahoo",
    };
  } catch (err) {
    console.error("[Yahoo] snapshot 실패:", err);
    return null;
  }
}

async function fetchHistorical(
  companyId: string,
  years: number,
): Promise<HistoricalPrice[]> {
  const ticker = tickerFromId(companyId);
  if (!ticker) return [];

  const end = new Date();
  const start = new Date(end);
  start.setFullYear(end.getFullYear() - years);

  try {
    // chart()는 historical()의 후속 API. period1/period2/interval로 호출
    const result = (await yahooFinance.chart(ticker, {
      period1: start,
      period2: end,
      interval: "1mo",
    })) as { quotes?: Array<{ date: Date; close: number | null }> } | null;

    const quotes = result?.quotes ?? [];
    return quotes
      .filter(
        (q): q is { date: Date; close: number } => typeof q.close === "number",
      )
      .map((q) => ({
        date: q.date.toISOString().slice(0, 10),
        closePrice: q.close,
      }));
  } catch (err) {
    console.error("[Yahoo] historical 실패:", err);
    return [];
  }
}

export const yahooAdapter: MarketDataAdapter = {
  source: "Yahoo",
  country: "*",

  async getSnapshot(companyId: string): Promise<MarketSnapshot | null> {
    const cached = marketDataCache.getSnapshot(companyId);
    if (cached) return cached;
    const fresh = await fetchSnapshot(companyId);
    if (fresh) marketDataCache.setSnapshot(companyId, fresh);
    return fresh;
  },

  async getHistoricalPrices(
    companyId: string,
    years: number,
  ): Promise<HistoricalPrice[]> {
    const cacheKey = `${companyId}|${years}y`;
    const cached = marketDataCache.getHistorical(cacheKey);
    if (cached) return cached;
    const fresh = await fetchHistorical(companyId, years);
    if (fresh.length > 0) marketDataCache.setHistorical(cacheKey, fresh);
    return fresh;
  },
};
