import type { NotificationItem } from "@/types/notification";
import type { CompanyNewsKeywords } from "@/types/news-keywords";
import { getMatchTokens } from "./name-aliases";

export interface FetchNaverNewsInput {
  // 검색 쿼리 토큰 — Naver에는 `"A" OR "B"` 형태로 join하여 전달
  searchTerms: string[];
  // 응답 title에 포함되어야 통과하는 필터 토큰 (OR 매칭)
  // 보통 searchTerms 합집합이지만 명시적으로 분리 (검색은 넓게, 필터는 정확하게 가능)
  filterTokens: string[];
  // 백워드 호환용 — 표시/메타 라벨
  companyId: string;
  companyName: string;
  display?: number; // 결과 수 (기본 20, 최대 100)
}

interface NaverNewsResponse {
  total: number;
  start: number;
  display: number;
  items: NaverNewsRawItem[];
}

interface NaverNewsRawItem {
  title: string; // <b>회사명</b> 강조 HTML 포함 가능
  originallink: string;
  link: string; // Naver 뉴스 링크
  description: string;
  pubDate: string; // RFC 822 (예: "Wed, 14 May 2026 09:00:00 +0900")
}

/**
 * 한 회사의 최근 뉴스 fetch.
 * 노이즈 제거: title에 companyName이 정확 포함 안 되면 제외.
 */
export async function fetchNaverNews(
  input: FetchNaverNewsInput,
): Promise<NotificationItem[]> {
  const clientId = process.env.NAVER_CLIENT_ID;
  const clientSecret = process.env.NAVER_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("NAVER_CLIENT_ID or NAVER_CLIENT_SECRET not set");
  }

  const display = Math.min(input.display ?? 20, 100);

  // 빈 토큰 방어 — searchTerms가 비면 companyName으로 fallback
  const terms =
    input.searchTerms.length > 0 ? input.searchTerms : [input.companyName];

  // 각 토큰은 따옴표 묶기, OR로 join
  const quotedQuery =
    terms.length === 1
      ? `"${terms[0]}"`
      : terms.map((t) => `"${t}"`).join(" OR ");

  const url = new URL("https://openapi.naver.com/v1/search/news.json");
  url.searchParams.set("query", quotedQuery);
  url.searchParams.set("display", String(display));
  url.searchParams.set("sort", "date");

  const res = await fetch(url.toString(), {
    headers: {
      "X-Naver-Client-Id": clientId,
      "X-Naver-Client-Secret": clientSecret,
    },
  });

  if (!res.ok) {
    // eslint-disable-next-line no-console
    console.warn(
      `Naver API error: ${res.status} for query ${quotedQuery}`,
    );
    return [];
  }

  const data = (await res.json()) as NaverNewsResponse;
  if (!Array.isArray(data.items)) return [];

  const total = data.items.length;
  const filtered: NotificationItem[] = [];
  for (const raw of data.items) {
    const item = normalizeNaverItem(
      raw,
      input.companyId,
      input.companyName,
      input.filterTokens,
    );
    if (item) filtered.push(item);
  }

  // 노이즈 비율 경고 (완화 후 기준): items가 5건 이상이고 70%+ 떨어지면
  // 회사명 약칭/별칭이 부족한 신호 — name-aliases.ts에 추가하거나
  // 사용자 키워드 입력 권장
  if (total >= 5) {
    const dropped = total - filtered.length;
    const droppedRate = dropped / total;
    if (droppedRate >= 0.7) {
      // eslint-disable-next-line no-console
      console.warn(
        `Naver news for ${quotedQuery}: ${dropped}/${total} dropped as noise (>=70%). ` +
          `Consider adding aliases or user keywords.`,
      );
    }
  }

  return filtered;
}

function normalizeNaverItem(
  item: NaverNewsRawItem,
  companyId: string,
  companyName: string,
  filterTokens: string[],
): NotificationItem | null {
  const title = stripHtml(item.title);
  const description = stripHtml(item.description);

  // filterTokens 중 하나라도 title에 정확 포함되어야 함 (노이즈 제거).
  // filterTokens가 비어있으면 getMatchTokens(companyName)으로 fallback.
  const tokens =
    filterTokens.length > 0 ? filterTokens : getMatchTokens(companyName);
  const matched = tokens.some((t) => title.includes(t));
  if (!matched) return null;

  // RFC 822 → ISO 8601 (파싱 실패 시 현재 시각으로 폴백)
  let publishedAt: string;
  try {
    const d = new Date(item.pubDate);
    publishedAt = Number.isNaN(d.getTime())
      ? new Date().toISOString()
      : d.toISOString();
  } catch {
    publishedAt = new Date().toISOString();
  }

  const publisher = extractPublisher(item.originallink || item.link);

  return {
    id: `naver_${hashString(item.link)}`,
    source: "naver",
    companyId,
    companyName,
    title,
    publishedAt,
    url: item.originallink || item.link, // 원본 매체 우선
    meta: {
      publisher,
      snippet: description.slice(0, 200), // 200자 컷
    },
  };
}

// ============== Raw 검색 (시장 뉴스용) ==============
// 회사 alias / 토큰 매칭 필터를 거치지 않은 raw 검색.
// 회사 알림은 "title에 회사명 포함" 필터가 노이즈 제거에 필수지만,
// 시장 키워드(예: "JKM")는 본문에만 언급되는 경우가 많아 같은 필터를 쓰면
// 진짜 시장 뉴스가 잘려나가고 동명이인/회사가 남는 역효과 발생.
// → 시장 도메인에서는 이 raw 함수를 사용.

export interface NaverRawNewsItem {
  title: string; // HTML stripped
  description: string; // HTML stripped
  link: string;
  originallink: string;
  pubDate: string; // RFC 822 원본
  publishedAt: string; // ISO 8601 (RFC 822 변환 실패 시 현재 시각)
  publisher: string;
  id: string; // link 기반 안정 해시
}

export interface NaverRawSearchResult {
  items: NaverRawNewsItem[];
  totalAvailable: number; // Naver가 보고한 DB 매칭 총 개수 (참고용)
}

/**
 * Naver 뉴스 검색 — 회사 alias/title 필터 적용 안 함.
 *
 * @param query 이미 따옴표 묶인 쿼리 (예: `"JKM"` 또는 `"A" OR "B"`)
 * @param display 결과 수 (기본 30, 최대 100 — Naver API 제한)
 */
export async function searchNaverNewsRaw(
  query: string,
  display: number = 30,
): Promise<NaverRawSearchResult> {
  const clientId = process.env.NAVER_CLIENT_ID;
  const clientSecret = process.env.NAVER_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("NAVER_CLIENT_ID or NAVER_CLIENT_SECRET not set");
  }

  const cappedDisplay = Math.min(Math.max(display, 1), 100);

  const url = new URL("https://openapi.naver.com/v1/search/news.json");
  url.searchParams.set("query", query);
  url.searchParams.set("display", String(cappedDisplay));
  url.searchParams.set("sort", "date");

  const res = await fetch(url.toString(), {
    headers: {
      "X-Naver-Client-Id": clientId,
      "X-Naver-Client-Secret": clientSecret,
    },
  });
  if (!res.ok) {
    // eslint-disable-next-line no-console
    console.warn(`Naver raw search error: ${res.status} for ${query}`);
    return { items: [], totalAvailable: 0 };
  }
  const data = (await res.json()) as NaverNewsResponse;
  if (!Array.isArray(data.items)) {
    return { items: [], totalAvailable: data?.total ?? 0 };
  }

  const items: NaverRawNewsItem[] = data.items.map((raw) => {
    const title = stripHtml(raw.title);
    const description = stripHtml(raw.description);
    let publishedAt: string;
    try {
      const d = new Date(raw.pubDate);
      publishedAt = Number.isNaN(d.getTime())
        ? new Date().toISOString()
        : d.toISOString();
    } catch {
      publishedAt = new Date().toISOString();
    }
    const link = raw.originallink || raw.link;
    return {
      title,
      description,
      link,
      originallink: raw.originallink,
      pubDate: raw.pubDate,
      publishedAt,
      publisher: extractPublisher(link),
      id: `naver_${hashString(raw.link)}`,
    };
  });

  return { items, totalAvailable: data.total ?? items.length };
}

/**
 * searchTerms 배열을 Naver 쿼리 문자열로 변환 (`"A" OR "B"` 형태).
 * 단일 토큰은 따옴표만 묶음. 공백/빈 문자열은 무시.
 */
export function buildNaverQuery(searchTerms: string[]): string {
  const cleaned = searchTerms.map((t) => t.trim()).filter(Boolean);
  if (cleaned.length === 0) return "";
  if (cleaned.length === 1) return `"${cleaned[0]}"`;
  return cleaned.map((t) => `"${t}"`).join(" OR ");
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .trim();
}

function extractPublisher(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    return host.split(".")[0];
  } catch {
    return "";
  }
}

// djb2 변형 해시 — id 안정성 목적, 충돌 가능성 낮음
function hashString(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) + h + s.charCodeAt(i);
    h = h & h; // 32bit 정수 유지
  }
  return Math.abs(h).toString(36);
}

/**
 * 회사별 사용자 키워드 + 정적 alias를 종합해서 검색·필터 토큰 산출.
 * - userKeywords.keywords가 비어있음 → 정적 매핑(getMatchTokens)만 사용 (기존 동작)
 * - 비어있지 않음 + mergeWithAliases=true → 사용자 키워드 ∪ 정적 매핑
 * - 비어있지 않음 + mergeWithAliases=false → 사용자 키워드만
 *
 * searchTerms vs filterTokens는 현재 동일 집합이지만 함수가 둘을 분리 받음 —
 * 향후 검색은 넓게 / 필터는 좁게 튜닝 여지 보존.
 */
function buildTokens(
  companyName: string,
  userKeywords: CompanyNewsKeywords | null | undefined,
): { searchTerms: string[]; filterTokens: string[] } {
  const aliasTokens = getMatchTokens(companyName);

  if (!userKeywords || userKeywords.keywords.length === 0) {
    return { searchTerms: [companyName], filterTokens: aliasTokens };
  }

  if (userKeywords.mergeWithAliases) {
    const merged = Array.from(
      new Set([...userKeywords.keywords, ...aliasTokens]),
    );
    return { searchTerms: merged, filterTokens: merged };
  }

  // merge=false: 사용자 키워드만
  return {
    searchTerms: userKeywords.keywords,
    filterTokens: userKeywords.keywords,
  };
}

/**
 * 여러 회사의 뉴스를 한 번에 fetch (워치리스트 통합).
 * 회사별 실패는 console.warn + 빈 배열로 격리.
 *
 * keywordsMap: 회사 ID → 사용자 키워드 매핑 (선택). 없으면 정적 alias만 사용.
 */
export async function fetchNaverNewsForCompanies(
  companies: Array<{ id: string; name: string }>,
  options?: {
    display?: number;
    keywordsMap?: Record<string, CompanyNewsKeywords>;
  },
): Promise<NotificationItem[]> {
  const promises = companies.map((c) => {
    const userKw = options?.keywordsMap?.[c.id];
    const { searchTerms, filterTokens } = buildTokens(c.name, userKw);
    return fetchNaverNews({
      searchTerms,
      filterTokens,
      companyId: c.id,
      companyName: c.name,
      display: options?.display,
    }).catch((err) => {
      // eslint-disable-next-line no-console
      console.warn(`Failed to fetch Naver news for ${c.name}:`, err);
      return [] as NotificationItem[];
    });
  });

  const results = await Promise.all(promises);
  return results
    .flat()
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
