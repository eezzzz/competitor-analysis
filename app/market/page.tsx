"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { KeywordManager } from "@/components/market/KeywordManager";
import { KeywordNewsSection } from "@/components/market/KeywordNewsSection";
import { listKeywordsSorted } from "@/lib/storage/market-keywords";
import { getEntry } from "@/lib/storage/market-news-cache";
import { fetchMarketNews } from "@/lib/market/service";
import type {
  MarketKeyword,
  MarketNewsItem,
} from "@/types/market-keyword";

export default function MarketPage() {
  const [hydrated, setHydrated] = useState(false);
  const [keywords, setKeywords] = useState<MarketKeyword[]>([]);
  const [byKeyword, setByKeyword] = useState<Record<string, MarketNewsItem[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fetchedByKeyword, setFetchedByKeyword] = useState<Record<string, string | null>>({});
  const [rawCountByKeyword, setRawCountByKeyword] = useState<Record<string, number | null>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);

  const loadKeywords = useCallback(() => {
    const list = listKeywordsSorted();
    setKeywords(list);
    return list;
  }, []);

  const refresh = useCallback(
    async (force: boolean) => {
      if (force) setRefreshing(true);
      else setLoading(true);
      try {
        const result = await fetchMarketNews({ forceRefresh: force });
        setByKeyword(result.byKeyword);
        setErrors(result.errors);
        // 키워드별 fetchedAt 갱신 (캐시 entry 기준)
        const byKwFetched: Record<string, string | null> = {};
        const byKwRaw: Record<string, number | null> = {};
        for (const kw of listKeywordsSorted()) {
          const entry = getEntry(kw.id);
          byKwFetched[kw.id] = entry?.fetchedAt ?? null;
          // result.rawCount이 우선 (이번 fetch 결과), 없으면 캐시 entry
          byKwRaw[kw.id] =
            result.rawCount[kw.id] ??
            entry?.rawCount ??
            (entry ? entry.items.length : null);
        }
        setFetchedByKeyword(byKwFetched);
        setRawCountByKeyword(byKwRaw);
        setLastFetchedAt(result.fetchedAt);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  // 초기 hydration — SSR 안전을 위해 mount 후 storage 접근
  useEffect(() => {
    setHydrated(true);
    loadKeywords();
    void refresh(false);
  }, [loadKeywords, refresh]);

  // 키워드 변경 (CRUD) 후 호출
  const handleKeywordChange = useCallback(() => {
    const list = loadKeywords();
    // 삭제된 키워드의 byKeyword/errors 항목도 정리
    const validIds = new Set(list.map((k) => k.id));
    setByKeyword((prev) => {
      const next: Record<string, MarketNewsItem[]> = {};
      for (const id of Object.keys(prev)) {
        if (validIds.has(id)) next[id] = prev[id];
      }
      return next;
    });
    setErrors((prev) => {
      const next: Record<string, string> = {};
      for (const id of Object.keys(prev)) {
        if (validIds.has(id)) next[id] = prev[id];
      }
      return next;
    });
    setRawCountByKeyword((prev) => {
      const next: Record<string, number | null> = {};
      for (const id of Object.keys(prev)) {
        if (validIds.has(id)) next[id] = prev[id];
      }
      return next;
    });
    // 새로 추가된 키워드의 뉴스 fetch (캐시 우선)
    void refresh(false);
  }, [loadKeywords, refresh]);

  const handleRetryKeyword = useCallback(
    async (keywordId: string) => {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[keywordId];
        return next;
      });
      try {
        const result = await fetchMarketNews({
          forceRefresh: true,
          keywordIds: [keywordId],
        });
        setByKeyword((prev) => ({ ...prev, ...result.byKeyword }));
        setErrors((prev) => ({ ...prev, ...result.errors }));
        const entry = getEntry(keywordId);
        setFetchedByKeyword((prev) => ({
          ...prev,
          [keywordId]: entry?.fetchedAt ?? null,
        }));
        setRawCountByKeyword((prev) => ({
          ...prev,
          [keywordId]:
            result.rawCount[keywordId] ?? entry?.rawCount ?? null,
        }));
      } catch {
        // service는 throw 안 함 — fallthrough
      }
    },
    [],
  );

  return (
    <div className="p-6 max-w-[1200px] mx-auto">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
            시황 모니터링
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            시장 전반 시황 키워드 기반 뉴스 모니터링
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {lastFetchedAt && (
            <span className="text-xs text-[var(--color-text-secondary)]">
              마지막 업데이트 {formatRelative(lastFetchedAt)}
            </span>
          )}
          <button
            type="button"
            onClick={() => void refresh(true)}
            disabled={refreshing || !hydrated}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--color-border)] text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-canvas)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <RefreshCw
              size={14}
              className={refreshing ? "animate-spin" : ""}
            />
            새로고침
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
        <aside>
          <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            {hydrated ? (
              <KeywordManager
                keywords={keywords}
                onChange={handleKeywordChange}
              />
            ) : (
              <div className="text-xs text-[var(--color-text-secondary)]">
                로딩 중...
              </div>
            )}
          </div>
        </aside>

        <main className="space-y-3">
          {!hydrated ? (
            <div className="text-sm text-[var(--color-text-secondary)] py-12 text-center">
              로딩 중...
            </div>
          ) : keywords.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
              <div className="text-sm text-[var(--color-text-primary)] font-medium">
                키워드를 추가해 시작하세요
              </div>
              <div className="mt-1 text-xs text-[var(--color-text-secondary)]">
                좌측 패널의 "키워드 추가" 버튼을 눌러 모니터링할 시장 키워드를 등록하세요.
              </div>
            </div>
          ) : (
            keywords.map((kw) => (
              <KeywordNewsSection
                key={kw.id}
                keyword={kw}
                items={byKeyword[kw.id] ?? []}
                fetchedAt={fetchedByKeyword[kw.id] ?? null}
                rawCount={rawCountByKeyword[kw.id] ?? null}
                error={errors[kw.id]}
                isLoading={loading}
                onRetry={() => void handleRetryKeyword(kw.id)}
              />
            ))
          )}
        </main>
      </div>
    </div>
  );
}

function formatRelative(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const diffMs = Date.now() - t;
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  return `${days}일 전`;
}
