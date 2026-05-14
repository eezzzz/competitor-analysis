import { naverAdapter } from "./naver";
import { yahooAdapter } from "./yahoo";
import type { MarketDataAdapter } from "./types";

export function getMarketAdapter(country: string): MarketDataAdapter {
  const c = country.toUpperCase();
  if (c === "KR") return naverAdapter;
  return yahooAdapter; // 그 외 모두 Yahoo
}
