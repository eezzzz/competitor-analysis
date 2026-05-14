"use client";

import { getRecentTransactions } from "@/lib/storage/transactions";
import {
  calculateTransactionValuation,
  type TransactionValuationResult,
} from "@/lib/valuation/transaction-valuation";

export interface CompanyFinancialSnapshot {
  marketCap: number; // 현재 시총 (원)
  netDebt: number; // 현재 Net Debt = 차입금 + 사채 + 리스부채 - 현금 - 단기금융상품
}

// 회사 ID에 대해 5년 이내 거래 valuation을 모두 계산.
// 거래 데이터는 localStorage(getRecentTransactions)에서 가져오므로
// 이 함수를 호출하는 컴포넌트는 반드시 'use client' 여야 함.
export function getTransactionValuations(
  companyId: string,
  snapshot: CompanyFinancialSnapshot,
): TransactionValuationResult[] {
  const transactions = getRecentTransactions(companyId, 5);

  return transactions
    .map((tx) => {
      try {
        return calculateTransactionValuation({
          transaction: tx,
          currentMarketCap: snapshot.marketCap,
          currentNetDebt: snapshot.netDebt,
        });
      } catch (e) {
        // 유효하지 않은 거래(stakePct≤0, value≤0 등)는 건너뛰고 로그만 남김
        // eslint-disable-next-line no-console
        console.warn(`[transaction-valuation] Skip invalid transaction ${tx.id}:`, e);
        return null;
      }
    })
    .filter((r): r is TransactionValuationResult => r !== null);
}
