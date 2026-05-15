import type { ValueChain } from "@/types/classification";

export const WATCHLIST_FILTER_KEY = "watchlist-vc-filter";

// 빈 배열 = "전체 보기"
export function getWatchlistFilter(): ValueChain[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WATCHLIST_FILTER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ValueChain[]) : [];
  } catch {
    return [];
  }
}

export function setWatchlistFilter(vc: ValueChain[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WATCHLIST_FILTER_KEY, JSON.stringify(vc));
  } catch {
    // 무시 (쿼터 초과 등)
  }
}
