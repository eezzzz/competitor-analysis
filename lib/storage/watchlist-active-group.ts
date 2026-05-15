export const WATCHLIST_ACTIVE_GROUP_KEY = "watchlist-active-group";

// 워치리스트 페이지의 활성 그룹 ID (null = 전체 워치리스트 모드)
// 단순 문자열 저장 — JSON.stringify 안 함

export function getActiveGroupId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(WATCHLIST_ACTIVE_GROUP_KEY);
    return v && v.length > 0 ? v : null;
  } catch {
    return null;
  }
}

export function setActiveGroupId(id: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (id === null || id === "") {
      window.localStorage.removeItem(WATCHLIST_ACTIVE_GROUP_KEY);
    } else {
      window.localStorage.setItem(WATCHLIST_ACTIVE_GROUP_KEY, id);
    }
  } catch {
    // 무시
  }
}
