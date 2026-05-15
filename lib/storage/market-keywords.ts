import type { MarketKeyword, MarketKeywordMap } from "@/types/market-keyword";

export const MARKET_KEYWORDS_KEY = "market-keywords";
// 시드 1회 보장용 — 값은 raw "true" 문자열 (JSON.stringify 안 함)
export const MARKET_KEYWORDS_SEEDED_KEY = "market-keywords-seeded";

interface SeedSpec {
  displayName: string;
  searchTerms: string[];
  order: number;
}

const SEED_KEYWORDS: SeedSpec[] = [
  { displayName: "Term (장기계약)", searchTerms: [], order: 0 },
  { displayName: "Spot (현물계약)", searchTerms: [], order: 1 },
  { displayName: "JKM 시장", searchTerms: [], order: 2 },
  { displayName: "HH 시장", searchTerms: [], order: 3 },
];

function readAll(): MarketKeywordMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MARKET_KEYWORDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as MarketKeywordMap;
    }
    return {};
  } catch {
    return {};
  }
}

function writeAll(map: MarketKeywordMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MARKET_KEYWORDS_KEY, JSON.stringify(map));
  } catch {
    // 쿼터 초과 — 조용히 무시 (CRUD는 다음 호출에서 재시도)
  }
}

function generateId(): string {
  // 시드의 order 충돌 방지 위해 timestamp + rand
  return `mk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// 시드 1회 보장 — 사용자가 모두 삭제하면 재시드 안 함 (의도적).
// 백업 복원 시나리오: import된 데이터가 있으면 seeded='true'로 강제 설정.
export function ensureSeeded(): void {
  if (typeof window === "undefined") return;
  try {
    if (
      window.localStorage.getItem(MARKET_KEYWORDS_SEEDED_KEY) === "true"
    ) {
      return;
    }
    // 이미 데이터가 있으면 시드 안 함, 플래그만 세팅 (백업 복원 케이스)
    const existing = window.localStorage.getItem(MARKET_KEYWORDS_KEY);
    if (existing) {
      try {
        const parsed = JSON.parse(existing);
        if (
          parsed &&
          typeof parsed === "object" &&
          !Array.isArray(parsed) &&
          Object.keys(parsed).length > 0
        ) {
          window.localStorage.setItem(MARKET_KEYWORDS_SEEDED_KEY, "true");
          return;
        }
      } catch {
        // 손상된 JSON — 무시하고 새 시드 진행
      }
    }
    const now = new Date().toISOString();
    const map: MarketKeywordMap = {};
    for (const seed of SEED_KEYWORDS) {
      // 시드 ID는 충돌 방지 위해 order suffix 포함
      const id = `mk_seed_${seed.order}_${Math.random().toString(36).slice(2, 6)}`;
      map[id] = {
        id,
        displayName: seed.displayName,
        searchTerms: seed.searchTerms,
        order: seed.order,
        createdAt: now,
        updatedAt: now,
      };
    }
    window.localStorage.setItem(MARKET_KEYWORDS_KEY, JSON.stringify(map));
    window.localStorage.setItem(MARKET_KEYWORDS_SEEDED_KEY, "true");
  } catch {
    // 무시
  }
}

export function getAllKeywords(): MarketKeywordMap {
  if (typeof window === "undefined") return {};
  ensureSeeded();
  return readAll();
}

export function getKeyword(id: string): MarketKeyword | null {
  return readAll()[id] ?? null;
}

// order 오름차순 (낮은 숫자가 먼저)
export function listKeywordsSorted(): MarketKeyword[] {
  if (typeof window === "undefined") return [];
  ensureSeeded();
  return Object.values(readAll()).sort((a, b) => a.order - b.order);
}

// 표시명 중복 검사 (trim/normalize 후 비교, excludeId는 자기 자신 갱신 시 제외)
export function isDisplayNameDuplicate(
  displayName: string,
  excludeId?: string,
): boolean {
  const trimmed = displayName.trim();
  if (!trimmed) return false;
  return Object.values(readAll()).some(
    (k) => k.displayName === trimmed && k.id !== excludeId,
  );
}

export function createKeyword(
  displayName: string,
  searchTerms: string[],
): MarketKeyword {
  if (typeof window === "undefined") {
    throw new Error("createKeyword must run on client");
  }
  const all = readAll();
  const maxOrder = Object.values(all).reduce(
    (acc, k) => (k.order > acc ? k.order : acc),
    -1,
  );
  const now = new Date().toISOString();
  const kw: MarketKeyword = {
    id: generateId(),
    displayName: displayName.trim(),
    searchTerms: searchTerms.map((s) => s.trim()).filter(Boolean),
    order: maxOrder + 1,
    createdAt: now,
    updatedAt: now,
  };
  all[kw.id] = kw;
  writeAll(all);
  return kw;
}

export function updateKeyword(
  id: string,
  patch: { displayName?: string; searchTerms?: string[]; order?: number },
): MarketKeyword | null {
  if (typeof window === "undefined") return null;
  const all = readAll();
  const existing = all[id];
  if (!existing) return null;
  const updated: MarketKeyword = {
    ...existing,
    ...(patch.displayName !== undefined
      ? { displayName: patch.displayName.trim() }
      : {}),
    ...(patch.searchTerms !== undefined
      ? {
          searchTerms: patch.searchTerms.map((s) => s.trim()).filter(Boolean),
        }
      : {}),
    ...(patch.order !== undefined ? { order: patch.order } : {}),
    updatedAt: new Date().toISOString(),
  };
  all[id] = updated;
  writeAll(all);
  return updated;
}

export function deleteKeyword(id: string): void {
  if (typeof window === "undefined") return;
  const all = readAll();
  delete all[id];
  writeAll(all);
}
