"use client";

import { useEffect, useState } from "react";
import { RequestQueue } from "@/lib/utils/request-queue";
import type { ValuationResponse } from "@/lib/types/valuation-api";

// 동시 2건, 시작 간격 300ms — DART 분당 제한·네이버 차단 안전권
const queue = new RequestQueue({ concurrency: 2, intervalMs: 300 });

// === 상태 저장소 ===
const cache = new Map<string, ValuationResponse>();
const errors = new Map<string, string>();
const inflight = new Map<string, Promise<ValuationResponse>>();

export type CompanyFetchState = "queued" | "running" | "cached" | "error";
const stateMap = new Map<string, CompanyFetchState>();

const listeners = new Set<() => void>();
function notify(): void {
  for (const l of listeners) l();
}

export function subscribeFetchStore(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

// === 공개 API ===

export function getCachedValuation(id: string): ValuationResponse | undefined {
  return cache.get(id);
}

export function getCompanyFetchState(id: string): CompanyFetchState | undefined {
  if (cache.has(id)) return "cached";
  return stateMap.get(id);
}

export function getCompanyError(id: string): string | undefined {
  return errors.get(id);
}

export function fetchValuationCached(
  companyId: string,
): Promise<ValuationResponse> {
  const cached = cache.get(companyId);
  if (cached) return Promise.resolve(cached);

  const existing = inflight.get(companyId);
  if (existing) return existing;

  errors.delete(companyId);
  stateMap.set(companyId, "queued");
  notify();

  const promise = queue.enqueue(async () => {
    stateMap.set(companyId, "running");
    notify();

    const res = await fetch(
      `/api/valuation/${encodeURIComponent(companyId)}`,
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error ?? `HTTP ${res.status}`);
    }
    return data as ValuationResponse;
  });

  inflight.set(companyId, promise);

  promise
    .then((data) => {
      cache.set(companyId, data);
      stateMap.delete(companyId);
      errors.delete(companyId);
      notify();
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      stateMap.set(companyId, "error");
      errors.set(companyId, msg);
      // eslint-disable-next-line no-console
      console.error(`[valuation] ${companyId} 실패:`, msg);
      notify();
    })
    .finally(() => {
      inflight.delete(companyId);
    });

  return promise;
}

// 강제 새로고침 — 캐시 무효화 후 재요청
export function refetchValuation(
  companyId: string,
): Promise<ValuationResponse> {
  cache.delete(companyId);
  errors.delete(companyId);
  stateMap.delete(companyId);
  return fetchValuationCached(companyId);
}

export function clearValuationCache(companyId?: string): void {
  if (companyId) {
    cache.delete(companyId);
    errors.delete(companyId);
    stateMap.delete(companyId);
  } else {
    cache.clear();
    errors.clear();
    stateMap.clear();
  }
  notify();
}

// === React 훅 ===

// 단일 회사 구독: 상태 변경 시 자동 re-render
export function useValuation(companyId: string | null | undefined): {
  data: ValuationResponse | undefined;
  state: CompanyFetchState | undefined;
  error: string | undefined;
} {
  const [, force] = useState(0);
  useEffect(() => {
    return subscribeFetchStore(() => force((n) => n + 1));
  }, []);

  if (!companyId) {
    return { data: undefined, state: undefined, error: undefined };
  }
  return {
    data: getCachedValuation(companyId),
    state: getCompanyFetchState(companyId),
    error: getCompanyError(companyId),
  };
}
