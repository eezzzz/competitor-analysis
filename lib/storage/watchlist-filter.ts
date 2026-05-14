import type { ValueChain } from "@/types/classification";

const KEY = "watchlist-vc-filter";

// 빈 배열 = "전체 보기"
export function getWatchlistFilter(): ValueChain[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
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
    window.localStorage.setItem(KEY, JSON.stringify(vc));
  } catch {
    // 무시 (쿼터 초과 등)
  }
}
