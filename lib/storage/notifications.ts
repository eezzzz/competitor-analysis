import type { NotificationItem } from "@/types/notification";

const CACHE_KEY = "notifications-cache";
export const NOTIFICATIONS_STATE_KEY = "notifications-state";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6시간
const RETENTION_DAYS = 90; // 90일 이상 오래된 알림 자동 삭제

interface NotificationsCache {
  items: NotificationItem[];
  fetchedAt: string; // ISO 8601
  bySource: Partial<Record<NotificationItem["source"], string>>;
}

export interface NotificationsState {
  read: Record<string, string>; // id → readAt (ISO)
  bookmarked: Record<string, string>; // id → bookmarkedAt (ISO)
  lastViewedAt?: string; // 알림 페이지 마지막 방문 시각
}

// ============== 캐시 ==============

export function getCachedNotifications(): NotificationsCache | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as NotificationsCache;
  } catch {
    return null;
  }
}

export function saveCachedNotifications(
  items: NotificationItem[],
  source?: NotificationItem["source"],
): void {
  if (typeof window === "undefined") return;

  const now = new Date().toISOString();
  const existing = getCachedNotifications();

  // 기존 items와 새 items를 id로 dedupe + 병합 (새 데이터 우선)
  const map = new Map<string, NotificationItem>();
  if (existing) {
    for (const it of existing.items) map.set(it.id, it);
  }
  for (const it of items) map.set(it.id, it);

  // 90일 cutoff (publishedAt 기준)
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - RETENTION_DAYS);
  const cutoffISO = cutoff.toISOString();

  const merged = Array.from(map.values())
    .filter((it) => it.publishedAt >= cutoffISO)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  // bySource 갱신
  const bySource: Partial<Record<NotificationItem["source"], string>> = {
    ...(existing?.bySource ?? {}),
  };
  if (source) {
    bySource[source] = now;
  } else {
    const sources = new Set(items.map((it) => it.source));
    for (const s of sources) bySource[s] = now;
  }

  const next: NotificationsCache = {
    items: merged,
    fetchedAt: now,
    bySource,
  };

  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // QuotaExceeded — 절반 잘라서 재시도
    // eslint-disable-next-line no-console
    console.warn("Notifications cache quota exceeded. Trimming half.");
    const trimmed: NotificationsCache = {
      ...next,
      items: next.items.slice(0, Math.floor(merged.length / 2)),
    };
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify(trimmed));
    } catch {
      // 최후의 보루: 캐시 클리어
      window.localStorage.removeItem(CACHE_KEY);
    }
  }
}

export function isCacheFresh(source?: NotificationItem["source"]): boolean {
  const cache = getCachedNotifications();
  if (!cache) return false;

  const checkTime = source ? cache.bySource?.[source] : cache.fetchedAt;
  if (!checkTime) return false;

  const age = Date.now() - new Date(checkTime).getTime();
  return age < CACHE_TTL_MS;
}

export function clearNotificationsCache(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CACHE_KEY);
  } catch {
    // 무시
  }
}

// ============== 읽음/북마크 상태 ==============

function getState(): NotificationsState {
  if (typeof window === "undefined") return { read: {}, bookmarked: {} };
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_STATE_KEY);
    if (!raw) return { read: {}, bookmarked: {} };
    const parsed = JSON.parse(raw);
    return {
      read: parsed?.read ?? {},
      bookmarked: parsed?.bookmarked ?? {},
      lastViewedAt: parsed?.lastViewedAt,
    };
  } catch {
    return { read: {}, bookmarked: {} };
  }
}

function saveState(state: NotificationsState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NOTIFICATIONS_STATE_KEY, JSON.stringify(state));
  } catch {
    // 무시
  }
}

export function markAsRead(id: string): void {
  const state = getState();
  if (state.read[id]) return; // 이미 읽음
  state.read[id] = new Date().toISOString();
  saveState(state);
}

export function markAllAsRead(ids: string[]): void {
  const state = getState();
  const now = new Date().toISOString();
  for (const id of ids) {
    if (!state.read[id]) state.read[id] = now;
  }
  saveState(state);
}

export function toggleBookmark(id: string): boolean {
  const state = getState();
  if (state.bookmarked[id]) {
    delete state.bookmarked[id];
    saveState(state);
    return false;
  }
  state.bookmarked[id] = new Date().toISOString();
  saveState(state);
  return true;
}

export function isRead(id: string): boolean {
  return Boolean(getState().read[id]);
}

export function isBookmarked(id: string): boolean {
  return Boolean(getState().bookmarked[id]);
}

export function getUnreadCount(items: NotificationItem[]): number {
  const state = getState();
  return items.filter((it) => !state.read[it.id]).length;
}

export function setLastViewedAt(): void {
  const state = getState();
  state.lastViewedAt = new Date().toISOString();
  saveState(state);
}

export function getLastViewedAt(): string | null {
  return getState().lastViewedAt ?? null;
}
