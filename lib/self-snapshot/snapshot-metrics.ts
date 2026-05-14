import type { PeerMatch } from "./peer-matching";
import type { ValuationResponse } from "@/lib/types/valuation-api";
import type { FinancialStatement } from "@/lib/data-sources/types";

export interface CompanyMetrics {
  companyId: string;
  companyName: string;

  // 지표 4개 (null 가능 — 데이터 없거나 계산 불가)
  evEbitda: number | null; // 배수 (예: 7.2)
  operatingMargin: number | null; // 비율 0~1 (예: 0.045 = 4.5%)
  debtRatio: number | null; // 비율 (예: 3.12 = 312%) — 총부채/자기자본
  revenueYoY: number | null; // 비율 (예: 0.08 = +8%)

  // 메타
  hasError: boolean;
  errorMessage?: string;
}

export interface SnapshotResult {
  self: CompanyMetrics;
  peers: CompanyMetrics[];
  medians: {
    evEbitda: number | null;
    operatingMargin: number | null;
    debtRatio: number | null;
    revenueYoY: number | null;
  };
  peerCountByMetric: {
    evEbitda: number;
    operatingMargin: number;
    debtRatio: number;
    revenueYoY: number;
  };
}

// 모듈 단위 캐시 — 30분 TTL
const metricsCache = new Map<string, CompanyMetrics>();
const cacheTimestamps = new Map<string, number>();
const CACHE_TTL_MS = 30 * 60 * 1000;

/**
 * 자사 + peer N개의 지표를 병렬 fetch + median 계산.
 */
export async function fetchSnapshotData(
  selfCompanyId: string,
  selfCompanyName: string,
  peers: PeerMatch[],
): Promise<SnapshotResult> {
  const allIds = [
    { id: selfCompanyId, name: selfCompanyName },
    ...peers.map((p) => ({ id: p.companyId, name: p.companyName })),
  ];

  const results = await Promise.all(
    allIds.map((c) => fetchCompanyMetrics(c.id, c.name)),
  );

  const self = results[0];
  const peerMetrics = results.slice(1);

  const medians = {
    evEbitda: calcMedian(peerMetrics.map((p) => p.evEbitda)),
    operatingMargin: calcMedian(peerMetrics.map((p) => p.operatingMargin)),
    debtRatio: calcMedian(peerMetrics.map((p) => p.debtRatio)),
    revenueYoY: calcMedian(peerMetrics.map((p) => p.revenueYoY)),
  };

  const peerCountByMetric = {
    evEbitda: peerMetrics.filter((p) => p.evEbitda !== null).length,
    operatingMargin: peerMetrics.filter((p) => p.operatingMargin !== null).length,
    debtRatio: peerMetrics.filter((p) => p.debtRatio !== null).length,
    revenueYoY: peerMetrics.filter((p) => p.revenueYoY !== null).length,
  };

  return { self, peers: peerMetrics, medians, peerCountByMetric };
}

async function fetchCompanyMetrics(
  companyId: string,
  companyName: string,
): Promise<CompanyMetrics> {
  const cached = metricsCache.get(companyId);
  const cachedAt = cacheTimestamps.get(companyId);
  if (cached && cachedAt && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cached;
  }

  try {
    const res = await fetch(`/api/valuation/${encodeURIComponent(companyId)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as ValuationResponse;
    const metrics = extractMetrics(companyId, companyName, data);
    metricsCache.set(companyId, metrics);
    cacheTimestamps.set(companyId, Date.now());
    return metrics;
  } catch (err) {
    return {
      companyId,
      companyName,
      evEbitda: null,
      operatingMargin: null,
      debtRatio: null,
      revenueYoY: null,
      hasError: true,
      errorMessage: String(err),
    };
  }
}

/**
 * 실제 ValuationResponse 구조에서 4개 지표 추출.
 * 응답 형태:
 *   { multiples: { current: { evToEbitda, ... }, ... },
 *     financials: FinancialStatement[]  // 평탄 배열, fiscalYear 정렬 미보장 }
 */
function extractMetrics(
  companyId: string,
  companyName: string,
  data: ValuationResponse,
): CompanyMetrics {
  try {
    // EV/EBITDA — 실제 필드명은 `evToEbitda`
    const evEbitda = data?.multiples?.current?.evToEbitda ?? null;

    // financials를 fiscalYear 내림차순 정렬
    const financials = Array.isArray(data?.financials) ? data.financials : [];
    const sorted = financials
      .slice()
      .sort((a, b) => b.fiscalYear - a.fiscalYear);

    // 최신 — revenue 있는 것 우선, 없으면 totalAssets로 fallback
    const latest: FinancialStatement | undefined =
      sorted.find((f) => f.revenue !== undefined) ??
      sorted.find((f) => f.totalAssets !== undefined);

    // 전년 — latest 다음으로 revenue 있는 것
    const latestYear = latest?.fiscalYear;
    const prev = latestYear
      ? sorted.find(
          (f) => f.fiscalYear < latestYear && f.revenue !== undefined,
        )
      : undefined;

    // 영업이익률 = operatingIncome / revenue
    const operatingMargin =
      latest?.operatingIncome !== undefined &&
      latest?.revenue !== undefined &&
      latest.revenue > 0
        ? latest.operatingIncome / latest.revenue
        : null;

    // 부채비율 = totalLiabilities / totalEquity (자기자본 ≤0이면 null)
    const debtRatio =
      latest?.totalLiabilities !== undefined &&
      latest?.totalEquity !== undefined &&
      latest.totalEquity > 0
        ? latest.totalLiabilities / latest.totalEquity
        : null;

    // 매출 YoY = (latest - prev) / prev
    const revenueYoY =
      latest?.revenue !== undefined &&
      prev?.revenue !== undefined &&
      prev.revenue > 0
        ? (latest.revenue - prev.revenue) / prev.revenue
        : null;

    return {
      companyId,
      companyName,
      evEbitda,
      operatingMargin,
      debtRatio,
      revenueYoY,
      hasError: false,
    };
  } catch (err) {
    return {
      companyId,
      companyName,
      evEbitda: null,
      operatingMargin: null,
      debtRatio: null,
      revenueYoY: null,
      hasError: true,
      errorMessage: `Extraction failed: ${String(err)}`,
    };
  }
}

/**
 * Median 계산. null/NaN/Infinity 모두 제외. 빈 배열이면 null.
 */
export function calcMedian(values: (number | null)[]): number | null {
  const valid = values
    .filter(
      (v): v is number =>
        v !== null && typeof v === "number" && Number.isFinite(v),
    )
    .sort((a, b) => a - b);

  if (valid.length === 0) return null;

  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 0
    ? (valid[mid - 1] + valid[mid]) / 2
    : valid[mid];
}

/**
 * 캐시 수동 클리어 (UI의 새로고침 버튼).
 */
export function clearSnapshotCache(): void {
  metricsCache.clear();
  cacheTimestamps.clear();
}
