export interface MarketSnapshot {
  companyId: string; // "KR-005930" 형식
  ticker: string; // "005930" 또는 "005930.KS"

  // 현재 시점
  currentPrice: number; // 주가
  currency: string; // "KRW", "USD" 등
  sharesOutstanding: number; // 발행주식수
  marketCap: number; // 시가총액 = price × shares

  // 메타
  fetchedAt: string; // 가져온 시각
  source: string; // "Naver", "Yahoo" 등
}

// 과거 주가 (월별 종가, 5년치)
export interface HistoricalPrice {
  date: string; // "2025-12-31" (월말)
  closePrice: number;
  marketCap?: number; // 그 시점 시가총액 (가능하면)
}

export interface MarketDataAdapter {
  readonly source: string;
  readonly country: string;

  // 현재 시점 스냅샷
  getSnapshot(companyId: string): Promise<MarketSnapshot | null>;

  // N년 시계열 주가 (월말 종가)
  getHistoricalPrices(
    companyId: string,
    years: number, // 보통 5
  ): Promise<HistoricalPrice[]>;
}
