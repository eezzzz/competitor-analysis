import type {
  TransactionMap,
  TransactionRecord,
} from "@/types/transaction";

export const TRANSACTIONS_KEY = "transaction-history";

function readAll(): TransactionMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(TRANSACTIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as TransactionMap;
    }
    return {};
  } catch {
    return {};
  }
}

function writeAll(map: TransactionMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(map));
  } catch {
    // 쿼터 초과 등 — 조용히 무시
  }
}

function generateId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `tx_${crypto.randomUUID()}`;
  }
  return `tx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getTransactions(companyId: string): TransactionRecord[] {
  const map = readAll();
  return map[companyId] ?? [];
}

export function getAllTransactions(): TransactionMap {
  return readAll();
}

export function addTransaction(
  companyId: string,
  record: Omit<
    TransactionRecord,
    "id" | "companyId" | "createdAt" | "updatedAt"
  >,
): TransactionRecord {
  const now = new Date().toISOString();
  const newRecord: TransactionRecord = {
    ...record,
    id: generateId(),
    companyId,
    createdAt: now,
    updatedAt: now,
  };

  const map = readAll();
  if (!map[companyId]) map[companyId] = [];
  map[companyId].push(newRecord);
  writeAll(map);

  return newRecord;
}

export function updateTransaction(
  companyId: string,
  id: string,
  updates: Partial<
    Omit<TransactionRecord, "id" | "companyId" | "createdAt">
  >,
): void {
  const map = readAll();
  const list = map[companyId];
  if (!list) return;

  const idx = list.findIndex((t) => t.id === id);
  if (idx === -1) return;

  list[idx] = {
    ...list[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  writeAll(map);
}

export function deleteTransaction(companyId: string, id: string): void {
  const map = readAll();
  const list = map[companyId];
  if (!list) return;

  map[companyId] = list.filter((t) => t.id !== id);
  writeAll(map);
}

// 5년 이내 거래만 필터링 (valuation에서 사용) — 최신순 정렬
export function getRecentTransactions(
  companyId: string,
  yearsBack: number = 5,
): TransactionRecord[] {
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - yearsBack);

  return getTransactions(companyId)
    .filter((t) => {
      const txDate = new Date(t.transactionDate);
      if (Number.isNaN(txDate.getTime())) return false;
      return txDate >= cutoff;
    })
    .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
}
