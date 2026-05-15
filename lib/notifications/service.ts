import type { NotificationItem } from "@/types/notification";
import type { CompanyNewsKeywords } from "@/types/news-keywords";
import { watchlistStorage } from "@/lib/storage/watchlist";
import {
  getCachedNotifications,
  isCacheFresh,
  saveCachedNotifications,
} from "@/lib/storage/notifications";
import { getAllKeywords } from "@/lib/storage/news-keywords";

export interface FetchOptions {
  forceRefresh?: boolean; // 캐시 무시하고 강제 fetch
  daysBack?: number; // 기본 7일 (DART에 적용 — Naver는 자체 정렬)
}

export interface FetchResult {
  items: NotificationItem[];
  fromCache: boolean;
  fetchedAt: string;
  errors: Array<{ source: string; message: string }>;
}

/**
 * 워치리스트 회사들의 모든 소스(DART + Naver) 알림 fetch.
 * 캐시 우선, 6시간 지났으면 재fetch.
 *
 * 호출 측은 'use client' 컴포넌트여야 함 (localStorage 접근).
 */
export async function fetchAllNotifications(
  options: FetchOptions = {},
): Promise<FetchResult> {
  const errors: Array<{ source: string; message: string }> = [];

  // 캐시 우선
  if (!options.forceRefresh && isCacheFresh()) {
    const cache = getCachedNotifications();
    if (cache) {
      return {
        items: cache.items,
        fromCache: true,
        fetchedAt: cache.fetchedAt,
        errors: [],
      };
    }
  }

  // 워치리스트에서 회사 정보 수집 (동기 + localStorage)
  const watchlistCompanies = getWatchlistCompaniesForNotifications();

  if (watchlistCompanies.length === 0) {
    return {
      items: [],
      fromCache: false,
      fetchedAt: new Date().toISOString(),
      errors: [],
    };
  }

  // 병렬 fetch (DART + Naver). 한쪽 실패해도 다른 쪽 결과 보존.
  const [dartItems, naverItems] = await Promise.all([
    fetchDartNotifications(
      watchlistCompanies.map((c) => c.id),
      options.daysBack,
    ).catch((err: unknown) => {
      errors.push({ source: "dart", message: String(err) });
      return [] as NotificationItem[];
    }),
    fetchNaverNotifications(
      watchlistCompanies,
      collectKeywordsForCompanies(watchlistCompanies),
    ).catch((err: unknown) => {
      errors.push({ source: "naver", message: String(err) });
      return [] as NotificationItem[];
    }),
  ]);

  const allItems = [...dartItems, ...naverItems].sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt),
  );

  // 캐시 저장 (90일 retention + dedup은 storage 함수가 처리)
  saveCachedNotifications(allItems);

  return {
    items: allItems,
    fromCache: false,
    fetchedAt: new Date().toISOString(),
    errors,
  };
}

/**
 * 워치리스트 항목을 알림 API에 맞는 형식으로 변환.
 * WatchlistItem.companyId/companyName → {id, name}
 */
function getWatchlistCompaniesForNotifications(): Array<{
  id: string;
  name: string;
}> {
  const items = watchlistStorage.getAll();
  return items.map((it) => ({
    id: it.companyId,
    name: it.companyName,
  }));
}

async function fetchDartNotifications(
  corpCodes: string[],
  daysBack: number = 7,
): Promise<NotificationItem[]> {
  const res = await fetch("/api/notifications/dart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ corpCodes, daysBack }),
  });
  if (!res.ok) throw new Error(`DART API ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.items) ? (data.items as NotificationItem[]) : [];
}

/**
 * 워치리스트 회사들 중 사용자 키워드가 등록된 회사만 추려서 keywordsMap 생성.
 * localStorage 접근이라 클라이언트 사이드에서만 호출됨 (service.ts 호출처는
 * 항상 'use client' 컴포넌트).
 */
function collectKeywordsForCompanies(
  companies: Array<{ id: string; name: string }>,
): Record<string, CompanyNewsKeywords> {
  const all = getAllKeywords();
  const map: Record<string, CompanyNewsKeywords> = {};
  for (const c of companies) {
    const kw = all[c.id];
    if (kw && kw.keywords.length > 0) {
      map[c.id] = kw;
    }
  }
  return map;
}

async function fetchNaverNotifications(
  companies: Array<{ id: string; name: string }>,
  keywordsMap: Record<string, CompanyNewsKeywords>,
): Promise<NotificationItem[]> {
  const res = await fetch("/api/notifications/naver", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companies, keywordsMap }),
  });
  if (!res.ok) throw new Error(`Naver API ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.items) ? (data.items as NotificationItem[]) : [];
}

// ============== Filter helpers ==============

export function filterByCompany(
  items: NotificationItem[],
  companyId: string,
): NotificationItem[] {
  return items.filter((it) => it.companyId === companyId);
}

export function filterBySource(
  items: NotificationItem[],
  sources: NotificationItem["source"][],
): NotificationItem[] {
  if (sources.length === 0) return items; // 빈 배열 = 모두
  return items.filter((it) => sources.includes(it.source));
}

export function filterUnread(
  items: NotificationItem[],
  isReadFn: (id: string) => boolean,
): NotificationItem[] {
  return items.filter((it) => !isReadFn(it.id));
}
