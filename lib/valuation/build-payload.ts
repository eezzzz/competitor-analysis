import { loadCorpCodes } from "@/lib/data-sources/dart/corp-code";
import {
  fetchDartFinancials5Years,
  type FsDiv,
} from "@/lib/data-sources/dart/financials";
import { getMarketAdapter } from "@/lib/market-data/registry";
import { calculateMultiples } from "@/lib/valuation/multiples";
import { getHistoricalMultiples } from "@/lib/valuation/historical";
import type { Company, FinancialStatement } from "@/lib/data-sources/types";
import type { MarketSnapshot } from "@/lib/market-data/types";
import type { ValuationMultiples } from "@/lib/valuation/multiples";
import type { HistoricalMultiples } from "@/lib/valuation/historical";

export interface ValuationPayload {
  company: Company;
  snapshot: MarketSnapshot;
  financials: FinancialStatement[];
  multiples: {
    current: ValuationMultiples;
    historical: HistoricalMultiples[];
  };
  warnings: string[];
}

export type BuildResult =
  | { ok: true; payload: ValuationPayload }
  | { ok: false; status: number; error: string; warnings?: string[] };

// 서버측 valuation payload 생성 — /api/valuation/[id]와 /api/valuation/relative 양쪽에서 사용
export async function buildValuationPayload(
  id: string,
  fsDiv: FsDiv = "CFS",
): Promise<BuildResult> {
  const warnings: string[] = [];

  const country = id.split("-")[0]?.toUpperCase();
  if (country !== "KR") {
    return {
      ok: false,
      status: 400,
      error: `현재는 한국(KR) 회사만 지원합니다. (요청: ${id})`,
    };
  }

  try {
    const codes = await loadCorpCodes();
    const rest = id.slice(3);
    let entry;
    if (rest.startsWith("CORP-")) {
      entry = codes.find((c) => c.corp_code === rest.slice(5));
    } else {
      entry = codes.find((c) => c.stock_code === rest);
    }
    if (!entry) {
      return {
        ok: false,
        status: 404,
        error: `회사를 찾을 수 없습니다: ${id}`,
      };
    }
    if (!entry.stock_code) {
      return {
        ok: false,
        status: 400,
        error: "비상장사는 valuation 계산을 지원하지 않습니다.",
      };
    }

    const company: Company = {
      id,
      name: entry.corp_name,
      nameEn: entry.corp_eng_name,
      country: "KR",
      ticker: `${entry.stock_code}.KS`,
      currency: "KRW",
      isListed: true,
      dataSource: "DART",
    };

    const [finResult, snapshot, historicalPrices] = await Promise.all([
      fetchDartFinancials5Years(entry.corp_code, { fsDiv, companyId: id }),
      getMarketAdapter("KR").getSnapshot(id),
      getMarketAdapter("KR").getHistoricalPrices(id, 5),
    ]);

    if (finResult.warnings.length > 0) {
      warnings.push(...finResult.warnings.map((w) => `[재무] ${w}`));
    }

    if (!snapshot) {
      return {
        ok: false,
        status: 502,
        error: "시장 데이터를 가져오지 못했습니다 (네이버 응답 실패).",
        warnings,
      };
    }

    const latestFs = finResult.statements
      .slice()
      .sort((a, b) => b.fiscalYear - a.fiscalYear)
      .find((f) => f.revenue !== undefined || f.totalAssets !== undefined);

    if (!latestFs) {
      return {
        ok: false,
        status: 404,
        error: "분석 가능한 재무제표가 없습니다.",
        warnings,
      };
    }

    const current = calculateMultiples({
      marketSnapshot: snapshot,
      financial: latestFs,
    });

    const years = finResult.statements
      .map((f) => f.fiscalYear)
      .sort((a, b) => a - b);

    let historical: HistoricalMultiples[] = [];
    if (historicalPrices.length === 0) {
      warnings.push("[시장] 히스토리 주가 없음 — 시계열 multiples 미산출");
    } else {
      historical = getHistoricalMultiples({
        years,
        financials: finResult.statements,
        historicalPrices,
        snapshot,
      });
      warnings.push(
        "[시계열] 발행주식수는 현재값을 모든 연도에 적용 (액면분할/유상증자 미반영)",
      );
    }

    return {
      ok: true,
      payload: {
        company,
        snapshot,
        financials: finResult.statements,
        multiples: { current, historical },
        warnings,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 500, error: message, warnings };
  }
}
