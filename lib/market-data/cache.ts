import type { HistoricalPrice, MarketSnapshot } from "./types";

const SNAPSHOT_TTL_MS = 60 * 60 * 1000; // 1시간
const HISTORICAL_TTL_MS = 24 * 60 * 60 * 1000; // 1일

interface Entry<T> {
  expiresAt: number;
  value: T;
}

const snapshotStore = new Map<string, Entry<MarketSnapshot>>();
const historicalStore = new Map<string, Entry<HistoricalPrice[]>>();

function getFresh<T>(store: Map<string, Entry<T>>, key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

export const marketDataCache = {
  getSnapshot(companyId: string): MarketSnapshot | null {
    return getFresh(snapshotStore, companyId);
  },
  setSnapshot(companyId: string, data: MarketSnapshot): void {
    snapshotStore.set(companyId, {
      expiresAt: Date.now() + SNAPSHOT_TTL_MS,
      value: data,
    });
  },
  getHistorical(companyId: string): HistoricalPrice[] | null {
    return getFresh(historicalStore, companyId);
  },
  setHistorical(companyId: string, data: HistoricalPrice[]): void {
    historicalStore.set(companyId, {
      expiresAt: Date.now() + HISTORICAL_TTL_MS,
      value: data,
    });
  },
};
