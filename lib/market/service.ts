import {
  getEntry,
  isFresh,
  setEntry,
} from "@/lib/storage/market-news-cache";
import { listKeywordsSorted } from "@/lib/storage/market-keywords";
import type { MarketNewsItem } from "@/types/market-keyword";

export interface FetchMarketNewsOptions {
  forceRefresh?: boolean; // 캐시 무시하고 API 호출
  keywordIds?: string[]; // 특정 키워드만 (없으면 전체)
  display?: number; // Naver display (기본 5)
}

export interface FetchMarketNewsResult {
  byKeyword: Record<string, MarketNewsItem[]>;
  errors: Record<string, string>; // keywordId → 에러 메시지
  fetchedAt: string;
  fromCache: Record<string, boolean>; // keywordId → cache hit 여부
  // Naver가 응답한 raw 개수 (자가 진단용). 0이면 검색어가 너무 좁다는 신호.
  rawCount: Record<string, number>;
}

/**
 * 시장 키워드 뉴스 일괄 fetch.
 * 캐시 우선 (6시간 TTL), forceRefresh로 강제 갱신.
 * 검색어 0개인 키워드는 API 호출 안 함 (빈 배열로 반환).
 * 키워드별 실패는 격리 — errors에 기록, 다른 키워드는 진행.
 *
 * 'use client' 컴포넌트에서만 호출 (localStorage 접근).
 */
export async function fetchMarketNews(
  options: FetchMarketNewsOptions = {},
): Promise<FetchMarketNewsResult> {
  const all = listKeywordsSorted();
  const targets = options.keywordIds
    ? all.filter((k) => options.keywordIds!.includes(k.id))
    : all;

  const result: FetchMarketNewsResult = {
    byKeyword: {},
    errors: {},
    fetchedAt: new Date().toISOString(),
    fromCache: {},
    rawCount: {},
  };

  await Promise.all(
    targets.map(async (kw) => {
      // 검색어 0개 — fetch 스킵
      if (kw.searchTerms.length === 0) {
        result.byKeyword[kw.id] = [];
        result.fromCache[kw.id] = false;
        result.rawCount[kw.id] = 0;
        return;
      }
      // 캐시 hit
      if (!options.forceRefresh) {
        const cached = getEntry(kw.id);
        if (isFresh(cached)) {
          result.byKeyword[kw.id] = cached!.items;
          result.fromCache[kw.id] = true;
          result.rawCount[kw.id] = cached!.rawCount ?? cached!.items.length;
          return;
        }
      }
      // API 호출
      try {
        const res = await fetch("/api/market/news", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            keywordId: kw.id,
            displayName: kw.displayName,
            searchTerms: kw.searchTerms,
            display: options.display,
          }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json();
        const items: MarketNewsItem[] = Array.isArray(data.items)
          ? data.items
          : [];
        const rawCount =
          typeof data.rawCount === "number" ? data.rawCount : items.length;
        setEntry(kw.id, items, rawCount);
        result.byKeyword[kw.id] = items;
        result.fromCache[kw.id] = false;
        result.rawCount[kw.id] = rawCount;
      } catch (e) {
        result.errors[kw.id] =
          e instanceof Error ? e.message : "unknown error";
        // stale 캐시라도 표시
        const cached = getEntry(kw.id);
        result.byKeyword[kw.id] = cached?.items ?? [];
        result.fromCache[kw.id] = cached !== null;
        result.rawCount[kw.id] = cached?.rawCount ?? cached?.items.length ?? 0;
      }
    }),
  );

  return result;
}
