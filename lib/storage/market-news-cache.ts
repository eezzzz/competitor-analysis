import type {
  MarketCacheEntry,
  MarketCacheMap,
  MarketNewsItem,
} from "@/types/market-keyword";

export const MARKET_NEWS_CACHE_KEY = "market-news-cache";
// 회사 알림 캐시와 동일 정책 (6시간)
const TTL_MS = 6 * 60 * 60 * 1000;

function readAll(): MarketCacheMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MARKET_NEWS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as MarketCacheMap;
    }
    return {};
  } catch {
    return {};
  }
}

function writeAll(map: MarketCacheMap): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(MARKET_NEWS_CACHE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function getCache(): MarketCacheMap {
  return readAll();
}

export function getEntry(keywordId: string): MarketCacheEntry | null {
  return readAll()[keywordId] ?? null;
}

export function isFresh(entry: MarketCacheEntry | null): boolean {
  if (!entry) return false;
  const fetched = new Date(entry.fetchedAt).getTime();
  if (Number.isNaN(fetched)) return false;
  return Date.now() - fetched < TTL_MS;
}

export function setEntry(
  keywordId: string,
  items: MarketNewsItem[],
  rawCount?: number,
): void {
  if (typeof window === "undefined") return;
  const all = readAll();
  all[keywordId] = {
    keywordId,
    items,
    fetchedAt: new Date().toISOString(),
    rawCount,
  };
  if (writeAll(all)) return;

  // 쿼터 초과 — 가장 오래된 entry부터 제거 후 재시도
  // eslint-disable-next-line no-console
  console.warn("Market cache write failed, evicting oldest entry");
  const sorted = Object.values(all).sort(
    (a, b) =>
      new Date(a.fetchedAt).getTime() - new Date(b.fetchedAt).getTime(),
  );
  if (sorted.length > 1) {
    delete all[sorted[0].keywordId];
    if (writeAll(all)) return;
  }
  // 두 번 실패 — 캐시 전체 클리어 (최후의 보루)
  try {
    window.localStorage.removeItem(MARKET_NEWS_CACHE_KEY);
  } catch {
    // 무시
  }
}

export function deleteEntry(keywordId: string): void {
  if (typeof window === "undefined") return;
  const all = readAll();
  if (!(keywordId in all)) return;
  delete all[keywordId];
  writeAll(all);
}

export function clearAll(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(MARKET_NEWS_CACHE_KEY);
  } catch {
    // 무시
  }
}
