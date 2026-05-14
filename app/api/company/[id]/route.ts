import { NextResponse, type NextRequest } from "next/server";
import { loadCorpCodes } from "@/lib/data-sources/dart/corp-code";
import {
  fetchDartFinancials5Years,
  type FsDiv,
} from "@/lib/data-sources/dart/financials";
import type { Company, FinancialStatement } from "@/lib/data-sources/types";

export const dynamic = "force-dynamic";

interface CacheEntry {
  expiresAt: number;
  payload: {
    company: Company;
    financials: FinancialStatement[];
    fetchedAt: string;
    warnings?: string[];
  };
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 1일
const memCache = new Map<string, CacheEntry>();

function parseFsDiv(value: string | null): FsDiv {
  return value === "OFS" ? "OFS" : "CFS";
}

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const fsDiv = parseFsDiv(request.nextUrl.searchParams.get("fsDiv"));

  const cacheKey = `${id}|${fsDiv}`;
  const cached = memCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload);
  }

  const country = id.split("-")[0]?.toUpperCase();
  if (country !== "KR") {
    return NextResponse.json(
      { error: `현재는 한국(KR) 회사만 지원합니다. (요청: ${id})` },
      { status: 400 },
    );
  }

  try {
    const codes = await loadCorpCodes();

    // id 형식: "KR-005930" (상장) 또는 "KR-CORP-00126380" (비상장/통합)
    let entry;
    const rest = id.slice(3); // "005930" or "CORP-00126380"
    if (rest.startsWith("CORP-")) {
      const corpCode = rest.slice(5);
      entry = codes.find((c) => c.corp_code === corpCode);
    } else {
      entry = codes.find((c) => c.stock_code === rest);
    }

    if (!entry) {
      return NextResponse.json(
        { error: `회사를 찾을 수 없습니다: ${id}` },
        { status: 404 },
      );
    }

    const company: Company = {
      id,
      name: entry.corp_name,
      nameEn: entry.corp_eng_name,
      country: "KR",
      ticker: entry.stock_code ? `${entry.stock_code}.KS` : undefined,
      currency: "KRW",
      isListed: !!entry.stock_code,
      dataSource: "DART",
    };

    const { statements, warnings } = await fetchDartFinancials5Years(
      entry.corp_code,
      { fsDiv, companyId: id },
    );

    const payload = {
      company,
      financials: statements,
      fetchedAt: new Date().toISOString(),
      warnings: warnings.length > 0 ? warnings : undefined,
    };

    memCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      payload,
    });

    return NextResponse.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
