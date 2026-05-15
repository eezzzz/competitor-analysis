import { WATCHLIST_KEY } from "./watchlist";
import { WATCHLIST_FILTER_KEY } from "./watchlist-filter";
import { COMPANY_TAGS_KEY } from "./tags";
import { TRANSACTIONS_KEY } from "./transactions";
import { NOTIFICATIONS_STATE_KEY } from "./notifications";
import { COMPANY_NEWS_KEYWORDS_KEY } from "./news-keywords";
import { PEER_GROUPS_KEY } from "./peer-groups";
import { WATCHLIST_ACTIVE_GROUP_KEY } from "./watchlist-active-group";
import {
  MARKET_KEYWORDS_KEY,
  MARKET_KEYWORDS_SEEDED_KEY,
} from "./market-keywords";
import { SELF_COMPANY_KEY } from "@/contexts/CompanyContext";
import {
  BACKUP_SCHEMA_VERSION,
  type BackupData,
  type BackupFile,
} from "@/types/backup";

// 알림 캐시(`notifications-cache`)는 의도적으로 백업 제외 — 노트북 이전 시
// 자동으로 재fetch되는 데이터라 보관 가치 없고 용량 큼.
const STORAGE_KEYS = {
  watchlist: WATCHLIST_KEY,
  watchlistFilter: WATCHLIST_FILTER_KEY,
  companyTags: COMPANY_TAGS_KEY,
  transactions: TRANSACTIONS_KEY,
  selfCompany: SELF_COMPANY_KEY,
  notificationsState: NOTIFICATIONS_STATE_KEY,
  companyNewsKeywords: COMPANY_NEWS_KEYWORDS_KEY,
  peerGroups: PEER_GROUPS_KEY,
  watchlistActiveGroup: WATCHLIST_ACTIVE_GROUP_KEY,
  marketKeywords: MARKET_KEYWORDS_KEY,
  marketKeywordsSeeded: MARKET_KEYWORDS_SEEDED_KEY,
} as const;

export class BackupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupValidationError";
  }
}

function readJSON<T>(key: string, fallback: T): T {
  const raw = window.localStorage.getItem(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeOrRemove(key: string, value: unknown): void {
  if (value === null || value === undefined) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify(value));
  }
}

// watchlistActiveGroup은 raw string으로 저장됨 (JSON.stringify 안 함).
// 일반 readJSON/writeOrRemove와 호환되지 않아 전용 헬퍼 사용.
function readRawString(key: string): string | null {
  const raw = window.localStorage.getItem(key);
  return raw && raw.length > 0 ? raw : null;
}

function writeOrRemoveRawString(key: string, value: string | null | undefined): void {
  if (value === null || value === undefined || value === "") {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, value);
  }
}

export function exportBackup(): BackupFile {
  if (typeof window === "undefined") {
    throw new Error("exportBackup must run on client");
  }
  const data: BackupData = {
    watchlist: readJSON(STORAGE_KEYS.watchlist, []),
    watchlistFilter: readJSON(STORAGE_KEYS.watchlistFilter, []),
    companyTags: readJSON(STORAGE_KEYS.companyTags, {}),
    transactions: readJSON(STORAGE_KEYS.transactions, {}),
    selfCompany: readJSON(STORAGE_KEYS.selfCompany, null),
    notificationsState: readJSON(STORAGE_KEYS.notificationsState, null),
    companyNewsKeywords: readJSON(STORAGE_KEYS.companyNewsKeywords, {}),
    peerGroups: readJSON(STORAGE_KEYS.peerGroups, {}),
    watchlistActiveGroup: readRawString(STORAGE_KEYS.watchlistActiveGroup),
    marketKeywords: readJSON(STORAGE_KEYS.marketKeywords, {}),
    marketKeywordsSeeded: readRawString(STORAGE_KEYS.marketKeywordsSeeded),
  };
  return {
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appName: "competitor-analysis",
    data,
  };
}

export function downloadBackupFile(): void {
  if (typeof window === "undefined") {
    throw new Error("downloadBackupFile must run on client");
  }
  const backup = exportBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const ts = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `competitor-analysis-backup-${ts}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateBackup(parsed: unknown): asserts parsed is BackupFile {
  if (!parsed || typeof parsed !== "object") {
    throw new BackupValidationError("JSON 형식이 올바르지 않습니다.");
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.appName !== "competitor-analysis") {
    throw new BackupValidationError("이 도구의 백업 파일이 아닙니다.");
  }
  if (typeof obj.version !== "number") {
    throw new BackupValidationError("스키마 버전이 누락되었습니다.");
  }
  if (obj.version > BACKUP_SCHEMA_VERSION) {
    throw new BackupValidationError(
      `이 백업은 더 최신 버전(v${obj.version})에서 생성되었습니다. 앱을 업데이트하세요.`,
    );
  }
  if (!obj.data || typeof obj.data !== "object") {
    throw new BackupValidationError("데이터 필드가 누락되었습니다.");
  }
  const required = [
    "watchlist",
    "companyTags",
    "transactions",
    "selfCompany",
  ];
  for (const key of required) {
    if (!(key in (obj.data as object))) {
      throw new BackupValidationError(`필수 필드 누락: ${key}`);
    }
  }
}

export async function importBackup(file: File): Promise<void> {
  if (typeof window === "undefined") {
    throw new Error("importBackup must run on client");
  }
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupValidationError(
      "JSON 파싱 실패. 파일이 손상되었거나 형식이 잘못되었습니다.",
    );
  }
  return importBackupFromObject(parsed);
}

// 객체 형태로 직접 import — 파일 IO 없는 경로 (예: 시드 데이터 부트스트랩).
// importBackup과 동일한 검증/적용 로직 사용.
export function importBackupFromObject(parsed: unknown): void {
  if (typeof window === "undefined") {
    throw new Error("importBackupFromObject must run on client");
  }
  validateBackup(parsed);
  const data = parsed.data;
  writeOrRemove(STORAGE_KEYS.watchlist, data.watchlist);
  writeOrRemove(STORAGE_KEYS.watchlistFilter, data.watchlistFilter);
  writeOrRemove(STORAGE_KEYS.companyTags, data.companyTags);
  writeOrRemove(STORAGE_KEYS.transactions, data.transactions);
  writeOrRemove(STORAGE_KEYS.selfCompany, data.selfCompany);
  writeOrRemove(STORAGE_KEYS.notificationsState, data.notificationsState);
  // companyNewsKeywords는 forward-compatible — 이전 v1 백업엔 없을 수 있음.
  // 누락 시 undefined → writeOrRemove가 removeItem 수행.
  writeOrRemove(
    STORAGE_KEYS.companyNewsKeywords,
    data.companyNewsKeywords,
  );
  // peerGroups / watchlistActiveGroup도 forward-compatible — 이전 백업엔 없을 수 있음.
  writeOrRemove(STORAGE_KEYS.peerGroups, data.peerGroups);
  // watchlistActiveGroup은 raw string 저장 — 전용 헬퍼로 처리.
  writeOrRemoveRawString(
    STORAGE_KEYS.watchlistActiveGroup,
    data.watchlistActiveGroup,
  );
  // marketKeywords + seeded 플래그 (forward-compatible).
  // 이전 백업엔 둘 다 없음 → undefined → writeOrRemove가 removeItem.
  // 그러면 marketKeywordsSeeded도 없는 상태가 되어 다음 방문 시 시드 트리거.
  writeOrRemove(STORAGE_KEYS.marketKeywords, data.marketKeywords);
  // seeded 플래그는 import된 키워드 유무에 따라 결정:
  //  - 키워드가 1개 이상 있으면 강제로 'true' (재시드 방지)
  //  - 비어있거나 누락이면 백업의 원래 값 따름 (보통 누락 → 제거 → 다음 방문 시 시드)
  const hasImportedKeywords =
    data.marketKeywords !== undefined &&
    data.marketKeywords !== null &&
    typeof data.marketKeywords === "object" &&
    Object.keys(data.marketKeywords).length > 0;
  if (hasImportedKeywords) {
    writeOrRemoveRawString(STORAGE_KEYS.marketKeywordsSeeded, "true");
  } else {
    writeOrRemoveRawString(
      STORAGE_KEYS.marketKeywordsSeeded,
      data.marketKeywordsSeeded,
    );
  }
}
