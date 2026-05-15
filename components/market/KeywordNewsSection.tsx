"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import type { MarketKeyword, MarketNewsItem } from "@/types/market-keyword";

interface Props {
  keyword: MarketKeyword;
  items: MarketNewsItem[];
  fetchedAt: string | null; // 키워드별 마지막 fetch (캐시 entry의 fetchedAt 또는 null)
  rawCount: number | null; // Naver가 응답한 raw 개수 (자가 진단용)
  error?: string;
  isLoading: boolean;
  defaultExpanded?: boolean;
  onRetry: () => void; // 에러 시 재시도 (forceRefresh)
}

const INITIAL_VISIBLE = 5;
const MAX_VISIBLE = 20;

export function KeywordNewsSection({
  keyword,
  items,
  fetchedAt,
  rawCount,
  error,
  isLoading,
  defaultExpanded = true,
  onRetry,
}: Props) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [expandedItems, setExpandedItems] = useState(false);

  const hasSearchTerms = keyword.searchTerms.length > 0;
  const visible = expandedItems ? items.slice(0, MAX_VISIBLE) : items.slice(0, INITIAL_VISIBLE);
  const hasMore = items.length > INITIAL_VISIBLE && !expandedItems;

  return (
    <section className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--color-canvas)] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          {expanded ? (
            <ChevronDown size={16} className="text-[var(--color-text-secondary)] shrink-0" />
          ) : (
            <ChevronRight size={16} className="text-[var(--color-text-secondary)] shrink-0" />
          )}
          <span className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
            {keyword.displayName}
          </span>
          <span className="text-xs text-[var(--color-text-secondary)] shrink-0">
            {hasSearchTerms
              ? rawCount !== null
                ? `${items.length}건 표시 / ${rawCount}건 응답`
                : `${items.length}건`
              : "검색어 미설정"}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[var(--color-text-secondary)] shrink-0">
          {hasSearchTerms && (
            <span className="hidden sm:inline truncate max-w-[200px]">
              {keyword.searchTerms.join(" / ")}
            </span>
          )}
          {fetchedAt && <span>{formatRelative(fetchedAt)}</span>}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4">
          {!hasSearchTerms ? (
            <div className="py-3 text-xs text-[var(--color-text-secondary)]">
              검색어를 추가해야 뉴스를 가져옵니다. 위 키워드 관리에서 편집하세요.
            </div>
          ) : isLoading && items.length === 0 ? (
            <div className="space-y-3 py-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-4 w-4/5" />
                  <Skeleton className="h-3 w-2/5" muted />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="py-3 flex items-start justify-between gap-3">
              <div className="text-xs text-[var(--color-negative)]">
                불러오기 실패: {error}
              </div>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs text-[var(--color-text-secondary)] border border-[var(--color-border)] hover:text-[var(--color-accent)] hover:border-[var(--color-accent)] transition-colors shrink-0"
              >
                <RefreshCw size={12} />
                다시 시도
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-3 text-xs text-[var(--color-text-secondary)]">
              최근 뉴스가 없습니다.
            </div>
          ) : (
            <>
              <ul className="space-y-3 py-2">
                {visible.map((item) => (
                  <li key={item.id} className="space-y-1">
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-sm text-[var(--color-text-primary)] hover:text-[var(--color-accent)] transition-colors leading-snug"
                    >
                      {item.title}
                    </a>
                    {item.description && (
                      <p className="text-xs text-[var(--color-text-secondary)] line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                    <div className="flex items-center gap-2 text-[11px] text-[var(--color-text-secondary)]">
                      {item.publisher && <span>{item.publisher}</span>}
                      {item.publisher && <span>·</span>}
                      <span>{formatRelative(item.publishedAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
              {hasMore && (
                <button
                  type="button"
                  onClick={() => setExpandedItems(true)}
                  className="mt-2 text-xs text-[var(--color-accent)] hover:opacity-80 transition-opacity"
                >
                  더 보기 ({Math.min(items.length, MAX_VISIBLE) - INITIAL_VISIBLE}건 추가)
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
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
  if (days < 7) return `${days}일 전`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
