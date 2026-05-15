import { NextResponse, type NextRequest } from "next/server";
import { fetchNaverNewsForCompanies } from "@/lib/data-sources/naver/news";
import { loadCorpCodes } from "@/lib/data-sources/dart/corp-code";
import { normalizeToStockCode } from "@/lib/data-sources/dart/id-mapping";
import type { CompanyNewsKeywords } from "@/types/news-keywords";

export const dynamic = "force-dynamic";

interface CompanyInput {
  id: string;
  name?: string; // 제공되면 그대로 사용, 안 되면 corp-code 데이터에서 조회
}

interface PostBody {
  companies?: unknown;
  display?: unknown;
  keywordsMap?: unknown;
}

function isValidKeywordsMap(
  x: unknown,
): x is Record<string, CompanyNewsKeywords> {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  for (const v of Object.values(x as Record<string, unknown>)) {
    if (!v || typeof v !== "object") return false;
    const r = v as Record<string, unknown>;
    if (!Array.isArray(r.keywords)) return false;
    if (!r.keywords.every((k) => typeof k === "string")) return false;
    if (typeof r.mergeWithAliases !== "boolean") return false;
  }
  return true;
}

function isCompanyInput(x: unknown): x is CompanyInput {
  if (!x || typeof x !== "object") return false;
  const r = x as Record<string, unknown>;
  return typeof r.id === "string" && (r.name === undefined || typeof r.name === "string");
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as PostBody;
    const inputs: CompanyInput[] = Array.isArray(body.companies)
      ? body.companies.filter(isCompanyInput)
      : [];
    const display =
      typeof body.display === "number" && body.display > 0
        ? body.display
        : undefined;

    if (inputs.length === 0) {
      return NextResponse.json({
        items: [],
        fetchedAt: new Date().toISOString(),
        total: 0,
        requested: 0,
        resolved: 0,
      });
    }

    if (inputs.length > 50) {
      return NextResponse.json(
        { error: "Too many companies (max 50)" },
        { status: 400 },
      );
    }

    // name 미제공 입력은 corp-code 데이터에서 조회 (stock_code 또는 corp_code)
    const needName = inputs.filter((c) => !c.name);
    const nameByCode = new Map<string, string>();

    if (needName.length > 0) {
      const all = await loadCorpCodes();
      const byStock = new Map<string, string>();
      const byCorp = new Map<string, string>();
      for (const co of all) {
        if (co.stock_code) byStock.set(co.stock_code.trim(), co.corp_name);
        if (co.corp_code) byCorp.set(co.corp_code, co.corp_name);
      }

      for (const input of needName) {
        const normalized = normalizeToStockCode(input.id);
        const name = byStock.get(normalized) ?? byCorp.get(normalized);
        if (name) nameByCode.set(input.id, name);
      }
    }

    const companies = inputs
      .map((c) => ({
        id: c.id,
        name: c.name ?? nameByCode.get(c.id) ?? "",
      }))
      .filter((c) => c.name.length > 0);

    if (companies.length === 0) {
      return NextResponse.json({
        items: [],
        fetchedAt: new Date().toISOString(),
        total: 0,
        requested: inputs.length,
        resolved: 0,
      });
    }

    const keywordsMap = isValidKeywordsMap(body.keywordsMap)
      ? body.keywordsMap
      : undefined;

    const items = await fetchNaverNewsForCompanies(companies, {
      display,
      keywordsMap,
    });

    return NextResponse.json({
      items,
      fetchedAt: new Date().toISOString(),
      total: items.length,
      requested: inputs.length,
      resolved: companies.length,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("Naver news API error:", err);
    return NextResponse.json(
      { error: "Failed to fetch news", detail: String(err) },
      { status: 500 },
    );
  }
}
