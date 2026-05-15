import { NextResponse, type NextRequest } from "next/server";
import {
  buildNaverQuery,
  searchNaverNewsRaw,
} from "@/lib/data-sources/naver/news";
import type { MarketNewsItem } from "@/types/market-keyword";

export const dynamic = "force-dynamic";

// 시장 뉴스 기본 display — 회사 알림 대비 넉넉히. (Naver 최대 100, 안전하게 30)
// 참고: 시장 키워드는 본문에 언급되는 경우가 많아 후처리 필터 안 함 →
// Naver가 응답한 모든 items가 그대로 표시 대상이 됨.
const DEFAULT_DISPLAY = 30;
const MAX_DISPLAY = 50;

interface PostBody {
  keywordId?: unknown;
  displayName?: unknown;
  searchTerms?: unknown;
  display?: unknown;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as PostBody;
    const keywordId = typeof body.keywordId === "string" ? body.keywordId : "";
    const searchTerms = Array.isArray(body.searchTerms)
      ? body.searchTerms.filter(
          (t): t is string => typeof t === "string" && t.trim().length > 0,
        )
      : [];
    const display =
      typeof body.display === "number" && body.display > 0
        ? Math.min(body.display, MAX_DISPLAY)
        : DEFAULT_DISPLAY;

    if (!keywordId || searchTerms.length === 0) {
      return NextResponse.json(
        { error: "invalid input: keywordId and searchTerms required" },
        { status: 400 },
      );
    }

    const query = buildNaverQuery(searchTerms);
    if (!query) {
      return NextResponse.json(
        { error: "empty query after sanitization" },
        { status: 400 },
      );
    }

    // 시장 뉴스: 회사 alias / title 토큰 필터 적용 안 함 (시장 키워드는
    // 본문에만 등장하는 경우가 많아 title 필터가 진짜 시장 뉴스를 잘라냄).
    const raw = await searchNaverNewsRaw(query, display);

    const items: MarketNewsItem[] = raw.items.map((it) => ({
      id: it.id,
      keywordId,
      title: it.title,
      description: it.description.slice(0, 200), // 200자 컷
      link: it.link,
      publisher: it.publisher,
      publishedAt: it.publishedAt,
    }));

    return NextResponse.json({
      items,
      rawCount: raw.items.length, // Naver가 응답한 raw 개수 (필터 적용 전)
      totalAvailable: raw.totalAvailable, // Naver DB 매칭 총 개수 (참고용)
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("Market news API error:", err);
    return NextResponse.json(
      { error: "Failed to fetch market news", detail: String(err) },
      { status: 500 },
    );
  }
}
