// 회사 도메인과 무관한 시장 시황 키워드.
// 회사용 NewsKeywords/CompanyTags와 구조 유사하지만 별도 도메인.

export interface MarketKeyword {
  id: string; // 예: "mk_<timestamp>_<rand>"
  displayName: string; // 사용자가 보는 이름 (예: "JKM 시장")
  searchTerms: string[]; // Naver 뉴스 검색에 OR로 합쳐질 키워드 배열
  order: number; // 표시 순서 (시드는 0..3)
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

export type MarketKeywordMap = Record<string, MarketKeyword>;

// API 응답 정규화 형태. NotificationItem과 구조 유사하나 시장 도메인 명시.
export interface MarketNewsItem {
  id: string; // 링크 해시 기반
  keywordId: string; // 어느 키워드로 검색됐는지
  title: string;
  description: string; // Naver description (HTML 제거된 본문 요약)
  link: string;
  publisher: string; // 매체명 (호스트 추출)
  publishedAt: string; // ISO 8601
}

export interface MarketCacheEntry {
  keywordId: string;
  items: MarketNewsItem[];
  fetchedAt: string; // ISO 8601, TTL 판정용
  // Naver가 마지막 fetch에서 응답한 raw 개수 (자가 진단용).
  // items.length는 우리 측 처리 결과 — 차이가 있으면 필터로 잘려나간 것.
  // 현재 시장 뉴스는 필터 안 하므로 items.length === rawCount.
  rawCount?: number;
}

export type MarketCacheMap = Record<string, MarketCacheEntry>;
