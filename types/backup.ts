import type { CompanyTags } from "./tags";
import type { TransactionRecord } from "./transaction";
import type { ValueChain } from "./classification";
import type { CompanyNewsKeywordsMap } from "./news-keywords";
import type { PeerGroupMap } from "./peer-group";
import type { MarketKeywordMap } from "./market-keyword";
import type { WatchlistItem } from "@/lib/storage/watchlist";
import type { NotificationsState } from "@/lib/storage/notifications";
import type { Company } from "@/lib/data-sources/types";

export const BACKUP_SCHEMA_VERSION = 1;

export interface BackupFile {
  version: number;
  exportedAt: string; // ISO 8601
  appName: "competitor-analysis";
  data: BackupData;
}

export interface BackupData {
  // lib/storage/watchlist.ts — WATCHLIST_KEY
  watchlist: WatchlistItem[];
  // lib/storage/watchlist-filter.ts — WATCHLIST_FILTER_KEY (빈 배열 = 전체 보기)
  watchlistFilter: ValueChain[];
  // lib/storage/tags.ts — COMPANY_TAGS_KEY
  companyTags: Record<string, CompanyTags>;
  // lib/storage/transactions.ts — TRANSACTIONS_KEY (TransactionMap)
  transactions: Record<string, TransactionRecord[]>;
  // contexts/CompanyContext.tsx — SELF_COMPANY_KEY
  selfCompany: Company | null;
  // lib/storage/notifications.ts — NOTIFICATIONS_STATE_KEY (캐시는 제외)
  notificationsState: NotificationsState | null;
  // lib/storage/news-keywords.ts — COMPANY_NEWS_KEYWORDS_KEY
  // (forward-compatible: 이전 v1 백업엔 없을 수 있으므로 validateBackup의
  //  required 배열에 포함하지 않음. importBackup에서 누락 시 빈 객체로 처리)
  companyNewsKeywords: CompanyNewsKeywordsMap;
  // lib/storage/peer-groups.ts — PEER_GROUPS_KEY (forward-compatible)
  peerGroups: PeerGroupMap;
  // lib/storage/watchlist-active-group.ts — WATCHLIST_ACTIVE_GROUP_KEY
  // 단순 문자열 (현재 선택된 그룹 ID) 또는 null. forward-compatible.
  watchlistActiveGroup?: string | null;
  // lib/storage/market-keywords.ts — MARKET_KEYWORDS_KEY (forward-compatible)
  marketKeywords?: MarketKeywordMap;
  // lib/storage/market-keywords.ts — MARKET_KEYWORDS_SEEDED_KEY
  // raw string 'true' 또는 null. import 시 키워드 있으면 'true'로 강제, 없으면 제거.
  marketKeywordsSeeded?: string | null;
  // market-news-cache는 6시간 TTL이라 백업 제외 (회사 알림 캐시와 동일 정책)
}
