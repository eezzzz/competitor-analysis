import type { FinancialStatement } from "@/lib/data-sources/types";

export interface EVComponents {
  marketCap: number;
  totalDebt: number; // 단기차입금 + 장기차입금 + 사채 + 유동성장기부채
  leaseLiabilities: number; // 단기 + 장기 리스부채
  preferredStock: number;
  nci: number; // 비지배지분
  cash: number;
  shortTermInvestments: number;
  enterpriseValue: number;
  currency: string;
  warnings: string[]; // 누락 항목 등
}

interface CalcParams {
  marketCap: number;
  marketCapCurrency: string;
  financial: FinancialStatement;
}

export function calculateEV(params: CalcParams): EVComponents {
  const { marketCap, marketCapCurrency, financial } = params;
  const warnings: string[] = [];

  if (!Number.isFinite(marketCap) || marketCap <= 0) {
    throw new Error("시가총액이 0 이하이거나 유효하지 않아 EV를 계산할 수 없습니다.");
  }

  if (
    financial.currency &&
    financial.currency.toUpperCase() !== marketCapCurrency.toUpperCase()
  ) {
    throw new Error(
      `통화 불일치: 시가총액 ${marketCapCurrency} vs 재무제표 ${financial.currency}. EV 계산 전 환산이 필요합니다.`,
    );
  }

  // 차입금: financials.ts에서 이미 단기차입금+장기차입금+사채+유동성장기부채를
  // 합산한 값(또는 broad fallback)을 totalDebt에 담아 보냄 → 그대로 사용
  let totalDebt: number;
  if (financial.totalDebt !== undefined) {
    totalDebt = financial.totalDebt;
  } else {
    totalDebt = 0;
    warnings.push("차입금 누락 (특정 + broad fallback 모두 실패) — EV 저평가 가능");
  }

  // 리스부채
  const leaseParts: number[] = [];
  if (financial.currentLeaseLiabilities !== undefined)
    leaseParts.push(financial.currentLeaseLiabilities);
  if (financial.nonCurrentLeaseLiabilities !== undefined)
    leaseParts.push(financial.nonCurrentLeaseLiabilities);
  const leaseLiabilities = leaseParts.reduce((s, v) => s + v, 0);
  if (leaseParts.length === 0) {
    warnings.push("리스부채 누락 - EV가 저평가될 수 있음 (IFRS 16 영업리스 미반영)");
  }

  // 우선주
  const preferredStock = financial.preferredStock ?? 0;
  if (financial.preferredStock === undefined) {
    // 우선주 없는 회사가 다수이므로 warning 대신 무시 (warnings에 안 넣음)
  }

  // 비지배지분
  const nci = financial.nonControllingInterest ?? 0;
  if (financial.nonControllingInterest === undefined) {
    warnings.push("비지배지분 누락 (연결재무제표가 아니거나 NCI=0 가능성)");
  }

  // 현금성자산
  const cash = financial.cash ?? 0;
  if (financial.cash === undefined) warnings.push("현금및현금성자산 누락");

  // 단기금융상품
  const shortTermInvestments = financial.shortTermInvestments ?? 0;
  if (financial.shortTermInvestments === undefined) {
    warnings.push("단기금융상품 누락 (있는 회사는 EV가 과대평가될 수 있음)");
  }

  const enterpriseValue =
    marketCap +
    totalDebt +
    leaseLiabilities +
    preferredStock +
    nci -
    cash -
    shortTermInvestments;

  return {
    marketCap,
    totalDebt,
    leaseLiabilities,
    preferredStock,
    nci,
    cash,
    shortTermInvestments,
    enterpriseValue,
    currency: marketCapCurrency,
    warnings,
  };
}
