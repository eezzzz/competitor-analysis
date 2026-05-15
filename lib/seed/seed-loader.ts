import { SELF_COMPANY_KEY } from "@/contexts/CompanyContext";
import { WATCHLIST_KEY } from "@/lib/storage/watchlist";
import { importBackupFromObject } from "@/lib/storage/backup";
import seedData from "@/seed-data.json";

// 마커가 'true'면 이미 시드 적용된 것 — 사용자가 데이터를 지워도 재시드 안 함.
// 버전 suffix는 시드 자체를 갱신해 강제 재배포할 때 (v1 → v2) 올림.
const SEED_LOADED_KEY = "seed-loaded-v1";

/**
 * 첫 진입 시 1회만 시드 데이터를 localStorage에 import.
 * 한 번 실행되면 SEED_LOADED_KEY 마커가 남아 다시 실행되지 않음.
 * 사용자가 데이터를 지우거나 변경해도 시드는 다시 안 채워짐.
 *
 * 호출 측: 'use client' 컴포넌트의 useEffect (마운트 1회).
 */
export function loadSeedIfFirstVisit(): void {
  if (typeof window === "undefined") return;

  try {
    // 이미 시드 로드 마커가 있으면 skip
    if (window.localStorage.getItem(SEED_LOADED_KEY) === "true") return;

    // 또는 사용자가 이미 데이터를 갖고 있으면 (다른 경로로 채워졌으면) skip.
    // 워치리스트나 자사 등록이 이미 있으면 시드 안 함.
    const hasExistingData =
      window.localStorage.getItem(WATCHLIST_KEY) ||
      window.localStorage.getItem(SELF_COMPANY_KEY);
    if (hasExistingData) {
      // 마커만 찍고 끝 — 추후 사용자가 다 지워도 의도 존중 (시드 무한 복원 방지)
      window.localStorage.setItem(SEED_LOADED_KEY, "true");
      return;
    }

    importBackupFromObject(seedData);
    window.localStorage.setItem(SEED_LOADED_KEY, "true");
    // eslint-disable-next-line no-console
    console.info("[Seed] First visit — seed data loaded");
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn("[Seed] Failed to load seed data:", e);
    // 실패해도 마커는 찍어 무한 시도 방지 (다음 방문에 다시 시도해도 같은 실패)
    try {
      window.localStorage.setItem(SEED_LOADED_KEY, "true");
    } catch {
      // 무시 (localStorage 자체가 사용 불가한 환경)
    }
  }
}
