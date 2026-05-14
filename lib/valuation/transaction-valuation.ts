import type { TransactionRecord } from "@/types/transaction";
import type { ValuationLabel } from "./relative-valuation";

// ValuationLabel은 relative-valuation.ts의 export를 재노출 (단일 소스)
export type { ValuationLabel };

// 라벨 분류 — decimal 입력(0.5 = 50%), 경계 컨벤션:
//   gap < -0.5             → very_undervalued
//   -0.5 ≤ gap < -0.1      → undervalued
//   -0.1 ≤ gap ≤ 0.1       → fair (양쪽 경계 포함)
//   0.1 < gap ≤ 0.5        → overvalued
//   gap > 0.5              → very_overvalued
//
// 주의: relative-valuation.ts의 classifyGap은 percent 입력 + `>=` 경계라
// 경계 처리가 다름. transaction valuation은 사용자 명세를 따른다.
export function getValuationLabel(gap: number): ValuationLabel {
  if (gap < -0.5) return "very_undervalued";
  if (gap < -0.1) return "undervalued";
  if (gap <= 0.1) return "fair";
  if (gap <= 0.5) return "overvalued";
  return "very_overvalued";
}

export interface TransactionValuationResult {
  transactionId: string;
  transactionDate: string;
  stakePct: number;
  transactionValueKrw: number;
  counterparty?: string;
  note?: string;

  // 계산 결과
  impliedEquityValue: number; // 거래가 × (100 / stakePct)
  impliedEV: number; // impliedEquityValue + currentNetDebt

  // 현재 시점 비교
  currentMarketCap: number;
  currentEV: number;
  currentNetDebt: number;

  // Gap (부호 규약: + = 현재가 고평가, - = 현재가 저평가)
  equityGap: number; // (currentMarketCap - impliedEquityValue) / impliedEquityValue
  evGap: number; // (currentEV - impliedEV) / impliedEV

  // 라벨 (Multiple valuation과 같은 5단계)
  equityLabel: ValuationLabel;
  evLabel: ValuationLabel;

  // 메타
  hasMajorityPremiumWarning: boolean; // stakePct ≥ 50일 때 true
  yearsAgo: number; // 거래 후 경과 연수 (소수점 가능)
}

export interface TransactionValuationInput {
  transaction: TransactionRecord;
  currentMarketCap: number;
  // Net Debt = 차입금 + 사채 + 리스부채 - 현금 - 단기금융상품
  // 한계: 거래 시점 Net Debt이 정확하지만 데이터 없어서 현재 시점 사용
  currentNetDebt: number;
}

export function calculateTransactionValuation(
  input: TransactionValuationInput,
): TransactionValuationResult {
  const { transaction, currentMarketCap, currentNetDebt } = input;

  if (transaction.stakePct <= 0 || transaction.stakePct > 100) {
    throw new Error(`Invalid stakePct: ${transaction.stakePct}`);
  }
  if (transaction.transactionValueKrw <= 0) {
    throw new Error(
      `Invalid transactionValueKrw: ${transaction.transactionValueKrw}`,
    );
  }

  // Pro rata로 100% 환산
  const impliedEquityValue =
    transaction.transactionValueKrw * (100 / transaction.stakePct);

  // EV = Equity + Net Debt (현재 시점 Net Debt 사용 — 한계는 위 주석 참고)
  const impliedEV = impliedEquityValue + currentNetDebt;
  const currentEV = currentMarketCap + currentNetDebt;

  // Gap (부호 규약: + = 현재가 > implied, 고평가)
  const equityGap =
    (currentMarketCap - impliedEquityValue) / impliedEquityValue;
  const evGap = (currentEV - impliedEV) / impliedEV;

  // 경과 연수 (yearsAgo는 표시용 — time value 보정 X)
  const txDate = new Date(transaction.transactionDate);
  const now = new Date();
  const yearsAgo =
    (now.getTime() - txDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);

  return {
    transactionId: transaction.id,
    transactionDate: transaction.transactionDate,
    stakePct: transaction.stakePct,
    transactionValueKrw: transaction.transactionValueKrw,
    counterparty: transaction.counterparty,
    note: transaction.note,

    impliedEquityValue,
    impliedEV,
    currentMarketCap,
    currentEV,
    currentNetDebt,

    equityGap,
    evGap,
    equityLabel: getValuationLabel(equityGap),
    evLabel: getValuationLabel(evGap),

    // Majority premium은 경고만 표시 — 계산 자체에는 보정 안 함
    hasMajorityPremiumWarning: transaction.stakePct >= 50,
    yearsAgo,
  };
}
