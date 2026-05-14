export interface TransactionRecord {
  id: string; // uuid 또는 timestamp 기반 ID
  companyId: string; // DART corp_code (또는 통합 ID)
  transactionDate: string; // ISO 8601 (YYYY-MM-DD)
  stakePct: number; // 거래 지분율 (0~100)
  transactionValueKrw: number; // 거래 금액 (원, 양수)
  counterparty?: string; // 거래 상대방 (선택)
  note?: string; // 메모 (선택)
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

// 키: companyId, 값: 그 회사의 거래 이력 배열
export type TransactionMap = Record<string, TransactionRecord[]>;
