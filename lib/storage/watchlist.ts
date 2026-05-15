"use client";

import { useCallback, useEffect, useState } from "react";
import type { Company } from "@/lib/data-sources/types";

export const WATCHLIST_KEY = "companyContext.watchlist";

export interface WatchlistItem {
  companyId: string; // "KR-018670"
  companyName: string;
  ticker?: string;
  country: string;
  addedAt: string; // ISO date
}

function readFromStorage(): WatchlistItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WatchlistItem[]) : [];
  } catch {
    return [];
  }
}

function writeToStorage(items: WatchlistItem[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(items));
}

function toItem(c: Company): WatchlistItem {
  return {
    companyId: c.id,
    companyName: c.name,
    ticker: c.ticker,
    country: c.country,
    addedAt: new Date().toISOString(),
  };
}

// 명령형 API (UI 외부에서 직접 호출 가능)
export const watchlistStorage = {
  getAll(): WatchlistItem[] {
    return readFromStorage();
  },
  add(company: Company): void {
    const items = readFromStorage();
    if (items.some((it) => it.companyId === company.id)) return;
    writeToStorage([...items, toItem(company)]);
  },
  remove(companyId: string): void {
    const items = readFromStorage().filter((it) => it.companyId !== companyId);
    writeToStorage(items);
  },
  has(companyId: string): boolean {
    return readFromStorage().some((it) => it.companyId === companyId);
  },
  clear(): void {
    writeToStorage([]);
  },
};

// React 훅
export function useWatchlist(): {
  items: WatchlistItem[];
  isHydrated: boolean;
  add: (company: Company) => void;
  remove: (companyId: string) => void;
  toggle: (company: Company) => void;
  isInWatchlist: (companyId: string) => boolean;
} {
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

  // 초기 hydration + 다른 탭 동기화
  useEffect(() => {
    setItems(readFromStorage());
    setIsHydrated(true);

    const onStorage = (e: StorageEvent) => {
      if (e.key !== WATCHLIST_KEY) return;
      try {
        const parsed = e.newValue ? JSON.parse(e.newValue) : [];
        setItems(Array.isArray(parsed) ? parsed : []);
      } catch {
        setItems([]);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const persist = useCallback((next: WatchlistItem[]) => {
    writeToStorage(next);
    setItems(next);
  }, []);

  const add = useCallback(
    (company: Company) => {
      const current = readFromStorage();
      if (current.some((it) => it.companyId === company.id)) return;
      persist([...current, toItem(company)]);
    },
    [persist],
  );

  const remove = useCallback(
    (companyId: string) => {
      const current = readFromStorage().filter(
        (it) => it.companyId !== companyId,
      );
      persist(current);
    },
    [persist],
  );

  const toggle = useCallback(
    (company: Company) => {
      const current = readFromStorage();
      if (current.some((it) => it.companyId === company.id)) {
        persist(current.filter((it) => it.companyId !== company.id));
      } else {
        persist([...current, toItem(company)]);
      }
    },
    [persist],
  );

  const isInWatchlist = useCallback(
    (companyId: string) => items.some((it) => it.companyId === companyId),
    [items],
  );

  return { items, isHydrated, add, remove, toggle, isInWatchlist };
}
