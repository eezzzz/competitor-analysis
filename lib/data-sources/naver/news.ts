import type { NotificationItem } from "@/types/notification";
import { getMatchTokens } from "./name-aliases";

export interface FetchNaverNewsInput {
  query: string; // 검색어 (보통 회사명)
  companyId: string; // 매칭할 회사 ID (메타에 저장)
  companyName: string; // 표시용 회사명 (제목 필터링에 사용)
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

  // 따옴표로 정확 일치 강제
  const quotedQuery = `"${input.query}"`;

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
      `Naver API error: ${res.status} for query "${input.query}"`,
    );
    return [];
  }

  const data = (await res.json()) as NaverNewsResponse;
  if (!Array.isArray(data.items)) return [];

  const total = data.items.length;
  const filtered: NotificationItem[] = [];
  for (const raw of data.items) {
    const item = normalizeNaverItem(raw, input.companyId, input.companyName);
    if (item) filtered.push(item);
  }

  // 노이즈 비율 경고 (완화 후 기준): items가 5건 이상이고 70%+ 떨어지면
  // 회사명 약칭/별칭이 부족한 신호 — name-aliases.ts에 추가 권고
  if (total >= 5) {
    const dropped = total - filtered.length;
    const droppedRate = dropped / total;
    if (droppedRate >= 0.7) {
      // eslint-disable-next-line no-console
      console.warn(
        `Naver news for "${input.query}": ${dropped}/${total} dropped as noise (>=70%). ` +
          `Consider adding aliases for this company in name-aliases.ts.`,
      );
    }
  }

  return filtered;
}

function normalizeNaverItem(
  item: NaverNewsRawItem,
  companyId: string,
  companyName: string,
): NotificationItem | null {
  const title = stripHtml(item.title);
  const description = stripHtml(item.description);

  // 회사명 약칭/별칭 중 하나라도 title에 정확 포함되어야 함 (노이즈 제거)
  const tokens = getMatchTokens(companyName);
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
 * 여러 회사의 뉴스를 한 번에 fetch (워치리스트 통합).
 * 회사별 실패는 console.warn + 빈 배열로 격리.
 */
export async function fetchNaverNewsForCompanies(
  companies: Array<{ id: string; name: string }>,
  options?: { display?: number },
): Promise<NotificationItem[]> {
  const promises = companies.map((c) =>
    fetchNaverNews({
      query: c.name,
      companyId: c.id,
      companyName: c.name,
      display: options?.display,
    }).catch((err) => {
      // eslint-disable-next-line no-console
      console.warn(`Failed to fetch Naver news for ${c.name}:`, err);
      return [] as NotificationItem[];
    }),
  );

  const results = await Promise.all(promises);
  return results
    .flat()
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
