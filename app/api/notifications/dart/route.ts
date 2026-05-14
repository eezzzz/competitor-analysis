import { NextResponse, type NextRequest } from "next/server";
import {
  DEFAULT_ALERT_TYPES,
  fetchDisclosuresForCompanies,
} from "@/lib/data-sources/dart/disclosures";
import {
  normalizeToStockCode,
  stockToCorpBatch,
} from "@/lib/data-sources/dart/id-mapping";

export const dynamic = "force-dynamic";

interface PostBody {
  corpCodes?: unknown;
  daysBack?: unknown;
  types?: unknown;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as PostBody;
    const rawIds: string[] = Array.isArray(body.corpCodes)
      ? body.corpCodes.filter((x): x is string => typeof x === "string")
      : [];
    const daysBack: number =
      typeof body.daysBack === "number" && body.daysBack > 0
        ? body.daysBack
        : 7;
    const types: string[] = Array.isArray(body.types)
      ? body.types.filter((x): x is string => typeof x === "string")
      : DEFAULT_ALERT_TYPES;

    if (rawIds.length === 0) {
      return NextResponse.json({
        items: [],
        fetchedAt: new Date().toISOString(),
        total: 0,
        unmappedIds: [],
      });
    }

    if (rawIds.length > 50) {
      return NextResponse.json(
        { error: "Too many companies (max 50)" },
        { status: 400 },
      );
    }

    // 입력 ID를 corp_code로 정규화:
    //   - 정규화 결과가 8자리 숫자면 corp_code 그대로 사용
    //   - 그 외(6자리 stock_code 등)는 stockToCorpBatch로 매핑
    const direct: string[] = [];
    const toConvert: string[] = [];
    for (const id of rawIds) {
      const normalized = normalizeToStockCode(id);
      if (/^\d{8}$/.test(normalized)) {
        direct.push(normalized);
      } else {
        toConvert.push(id);
      }
    }

    const { mapped, failed } = await stockToCorpBatch(toConvert);
    const corpCodes = [...direct, ...mapped];

    if (failed.length > 0) {
      // eslint-disable-next-line no-console
      console.warn(
        `DART notifications: ${failed.length} IDs could not map:`,
        failed,
      );
    }

    if (corpCodes.length === 0) {
      return NextResponse.json({
        items: [],
        fetchedAt: new Date().toISOString(),
        total: 0,
        unmappedIds: failed,
      });
    }

    const items = await fetchDisclosuresForCompanies(corpCodes, {
      daysBack,
      types,
    });

    return NextResponse.json({
      items,
      fetchedAt: new Date().toISOString(),
      total: items.length,
      unmappedIds: failed,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("DART notifications API error:", err);
    return NextResponse.json(
      { error: "Failed to fetch disclosures", detail: String(err) },
      { status: 500 },
    );
  }
}
