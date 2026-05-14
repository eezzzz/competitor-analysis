import type { Company, FinancialStatement } from "@/lib/data-sources/types";
import type { MarketSnapshot } from "@/lib/market-data/types";
import type { ValuationMultiples } from "./multiples";

export type AggregateMethod = "median" | "mean" | "trimmed_mean";

export type MultipleType = "EV/EBITDA" | "EV/Sales" | "PER" | "PBR";

export type ValuationLabel =
  | "very_undervalued"
  | "undervalued"
  | "fair"
  | "overvalued"
  | "very_overvalued";

export interface RelativeValuationInput {
  target: {
    company: Company;
    snapshot: MarketSnapshot;
    financial: FinancialStatement;
    multiples: ValuationMultiples;
  };
  peers: Array<{
    company: Company;
    multiples: ValuationMultiples;
  }>;
  aggregateMethod: AggregateMethod;
}

export interface RelativeValuationResult {
  multipleType: MultipleType;

  peerValues: number[];
  peerCount: number;
  peerAggregate: number;

  targetFundamental: number;
  targetFundamentalLabel: string;

  theoreticalEV?: number;
  theoreticalMarketCap?: number;
  theoreticalPrice: number;
  currentPrice: number;

  gap: number; // (current - theoretical) / theoretical × 100
  valuationLabel: ValuationLabel;

  warnings: string[];
}

export interface RelativeValuationOutput {
  target: Company;
  peers: Company[];
  aggregateMethod: AggregateMethod;
  results: RelativeValuationResult[];
  evaluatedAt: string;
  globalWarnings: string[];
}

// === 대푯값 ===
export function calculateAggregate(
  values: number[],
  method: AggregateMethod,
): number {
  const valid = values.filter((v) => typeof v === "number" && isFinite(v));
  if (valid.length === 0) return NaN;

  if (method === "median") {
    const sorted = [...valid].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  if (method === "mean") {
    return valid.reduce((s, v) => s + v, 0) / valid.length;
  }

  // trimmed_mean: 상하 10% 제외
  const sorted = [...valid].sort((a, b) => a - b);
  const trimCount = Math.floor(sorted.length * 0.1);
  const trimmed = sorted.slice(trimCount, sorted.length - trimCount);
  const target = trimmed.length > 0 ? trimmed : sorted;
  return target.reduce((s, v) => s + v, 0) / target.length;
}

// === 평가 라벨 ===
function classifyGap(gap: number): ValuationLabel {
  if (gap >= 50) return "very_overvalued";
  if (gap >= 10) return "overvalued";
  if (gap >= -10) return "fair";
  if (gap >= -50) return "undervalued";
  return "very_undervalued";
}

// === EV 구성요소를 활용한 시총 ↔ EV 역산 ===
// EV = marketCap + totalDebt + leaseLiabilities + preferredStock + nci - cash - shortTermInvestments
// → marketCap = EV - totalDebt - leaseLiabilities - preferredStock - nci + cash + shortTermInvestments
function evToMarketCap(ev: number, mults: ValuationMultiples): number {
  const c = mults.evComponents;
  return (
    ev -
    c.totalDebt -
    c.leaseLiabilities -
    c.preferredStock -
    c.nci +
    c.cash +
    c.shortTermInvestments
  );
}

// === 각 multiple별 계산 ===

interface BuildContext {
  peers: RelativeValuationInput["peers"];
  target: RelativeValuationInput["target"];
  method: AggregateMethod;
  shares: number;
}

function evaluateEVMultiple(
  ctx: BuildContext,
  multipleType: "EV/EBITDA" | "EV/Sales",
  fundamental: number | undefined,
  fundamentalLabel: string,
): RelativeValuationResult {
  const warnings: string[] = [];
  const key = multipleType === "EV/EBITDA" ? "evToEbitda" : "evToSales";

  // peer 값 수집
  const allValues = ctx.peers.map((p) => p.multiples[key]);
  const peerValues = allValues.filter(
    (v): v is number => v !== null && v !== undefined && Number.isFinite(v),
  );
  const droppedCount = ctx.peers.length - peerValues.length;
  if (droppedCount > 0) {
    warnings.push(
      `${droppedCount}개 peer는 ${multipleType} 값이 없어 통계에서 제외됨`,
    );
  }
  if (peerValues.length < 3) {
    warnings.push(`유효 peer ${peerValues.length}개 — 결과 신뢰도 낮음`);
  }
  const peerAggregate = calculateAggregate(peerValues, ctx.method);

  if (
    fundamental === undefined ||
    fundamental === null ||
    !Number.isFinite(fundamental) ||
    fundamental === 0
  ) {
    warnings.push(
      `대상 회사 ${fundamentalLabel} 데이터 없음 또는 0 — 이론값 산출 불가`,
    );
    return {
      multipleType,
      peerValues,
      peerCount: peerValues.length,
      peerAggregate,
      targetFundamental: fundamental ?? 0,
      targetFundamentalLabel: fundamentalLabel,
      theoreticalEV: undefined,
      theoreticalMarketCap: undefined,
      theoreticalPrice: NaN,
      currentPrice: ctx.target.snapshot.currentPrice,
      gap: NaN,
      valuationLabel: "fair",
      warnings,
    };
  }

  if (!Number.isFinite(peerAggregate)) {
    warnings.push("Peer 대푯값 산출 불가 — 유효 값 없음");
    return {
      multipleType,
      peerValues,
      peerCount: peerValues.length,
      peerAggregate: NaN,
      targetFundamental: fundamental,
      targetFundamentalLabel: fundamentalLabel,
      theoreticalEV: undefined,
      theoreticalMarketCap: undefined,
      theoreticalPrice: NaN,
      currentPrice: ctx.target.snapshot.currentPrice,
      gap: NaN,
      valuationLabel: "fair",
      warnings,
    };
  }

  const theoreticalEV = peerAggregate * fundamental;
  const theoreticalMarketCap = evToMarketCap(
    theoreticalEV,
    ctx.target.multiples,
  );
  const theoreticalPrice = theoreticalMarketCap / ctx.shares;
  const currentPrice = ctx.target.snapshot.currentPrice;
  const gap = ((currentPrice - theoreticalPrice) / theoreticalPrice) * 100;

  return {
    multipleType,
    peerValues,
    peerCount: peerValues.length,
    peerAggregate,
    targetFundamental: fundamental,
    targetFundamentalLabel: fundamentalLabel,
    theoreticalEV,
    theoreticalMarketCap,
    theoreticalPrice,
    currentPrice,
    gap,
    valuationLabel: classifyGap(gap),
    warnings,
  };
}

function evaluatePerOrPbr(
  ctx: BuildContext,
  multipleType: "PER" | "PBR",
): RelativeValuationResult {
  const warnings: string[] = [];
  const key = multipleType === "PER" ? "per" : "pbr";

  // peer 값 수집
  const allValues = ctx.peers.map((p) => p.multiples[key]);
  const peerValues = allValues.filter(
    (v): v is number => v !== null && v !== undefined && Number.isFinite(v),
  );
  const droppedCount = ctx.peers.length - peerValues.length;
  if (droppedCount > 0) {
    warnings.push(
      `${droppedCount}개 peer는 ${multipleType} 값이 없어 통계에서 제외됨`,
    );
  }
  if (peerValues.length < 3) {
    warnings.push(`유효 peer ${peerValues.length}개 — 결과 신뢰도 낮음`);
  }
  const peerAggregate = calculateAggregate(peerValues, ctx.method);

  const fundamental =
    multipleType === "PER"
      ? ctx.target.multiples.eps
      : ctx.target.multiples.bvps;
  const fundamentalLabel = multipleType === "PER" ? "EPS" : "BPS";

  if (
    fundamental === undefined ||
    fundamental === null ||
    !Number.isFinite(fundamental) ||
    fundamental === 0
  ) {
    warnings.push(
      `대상 회사 ${fundamentalLabel} 데이터 없음 또는 0 — 이론값 산출 불가`,
    );
    return {
      multipleType,
      peerValues,
      peerCount: peerValues.length,
      peerAggregate,
      targetFundamental: fundamental ?? 0,
      targetFundamentalLabel: fundamentalLabel,
      theoreticalPrice: NaN,
      currentPrice: ctx.target.snapshot.currentPrice,
      gap: NaN,
      valuationLabel: "fair",
      warnings,
    };
  }

  if (!Number.isFinite(peerAggregate)) {
    warnings.push("Peer 대푯값 산출 불가 — 유효 값 없음");
    return {
      multipleType,
      peerValues,
      peerCount: peerValues.length,
      peerAggregate: NaN,
      targetFundamental: fundamental,
      targetFundamentalLabel: fundamentalLabel,
      theoreticalPrice: NaN,
      currentPrice: ctx.target.snapshot.currentPrice,
      gap: NaN,
      valuationLabel: "fair",
      warnings,
    };
  }

  const theoreticalPrice = peerAggregate * fundamental;
  const theoreticalMarketCap = theoreticalPrice * ctx.shares;
  const currentPrice = ctx.target.snapshot.currentPrice;
  const gap = ((currentPrice - theoreticalPrice) / theoreticalPrice) * 100;

  return {
    multipleType,
    peerValues,
    peerCount: peerValues.length,
    peerAggregate,
    targetFundamental: fundamental,
    targetFundamentalLabel: fundamentalLabel,
    // PER/PBR은 EV 기반 산출 안 함
    theoreticalMarketCap,
    theoreticalPrice,
    currentPrice,
    gap,
    valuationLabel: classifyGap(gap),
    warnings,
  };
}

// === 메인 함수 ===
export function calculateRelativeValuation(
  input: RelativeValuationInput,
): RelativeValuationOutput {
  const globalWarnings: string[] = [
    "발행주식수는 현재값을 시계열 전반에 적용 (액면분할/유상증자 미반영)",
  ];

  const shares = input.target.snapshot.sharesOutstanding;
  if (!shares || shares <= 0) {
    globalWarnings.push("발행주식수 데이터 없음 또는 0 — 주가 계산 불가");
  }

  const ctx: BuildContext = {
    peers: input.peers,
    target: input.target,
    method: input.aggregateMethod,
    shares: shares > 0 ? shares : 1, // 0이면 NaN 방지용
  };

  const results: RelativeValuationResult[] = [
    evaluateEVMultiple(
      ctx,
      "EV/EBITDA",
      input.target.financial.ebitda,
      "EBITDA",
    ),
    evaluateEVMultiple(
      ctx,
      "EV/Sales",
      input.target.financial.revenue,
      "Sales",
    ),
    evaluatePerOrPbr(ctx, "PER"),
    evaluatePerOrPbr(ctx, "PBR"),
  ];

  return {
    target: input.target.company,
    peers: input.peers.map((p) => p.company),
    aggregateMethod: input.aggregateMethod,
    results,
    evaluatedAt: new Date().toISOString(),
    globalWarnings,
  };
}
