"use client";

import { useEffect, useMemo, useState } from "react";
import {
  fetchAllNotifications,
  filterByCompany,
  filterBySource,
} from "@/lib/notifications/service";
import {
  isBookmarked,
  isRead,
  markAsRead,
  setLastViewedAt,
  toggleBookmark,
} from "@/lib/storage/notifications";
import type { NotificationItem } from "@/types/notification";
import { watchlistStorage } from "@/lib/storage/watchlist";

type SourceFilter = "all" | "dart" | "naver" | "bookmarked";
type ReadFilter = "all" | "unread" | "read";

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string>("");

  // 필터 상태 (페이지 떠나면 리셋 — 의도적 단순화)
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [companyFilter, setCompanyFilter] = useState<string>("all");
  const [readFilter, setReadFilter] = useState<ReadFilter>("all");

  const [displayLimit, setDisplayLimit] = useState(30);

  // 강제 리렌더용 (read/bookmark 상태 변경 시)
  const [readVersion, setReadVersion] = useState(0);

  // 초기 로드
  useEffect(() => {
    let cancelled = false;

    fetchAllNotifications()
      .then((result) => {
        if (cancelled) return;
        setItems(result.items);
        setFetchedAt(result.fetchedAt);
        if (result.errors.length > 0) {
          setError(`${result.errors.length}개 소스 fetch 실패`);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(String(err));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          // 페이지 진입 시점을 lastViewedAt으로 저장 → 헤더 배지 리셋
          setLastViewedAt();
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRefresh() {
    setRefreshing(true);
    setError(null);
    try {
      const result = await fetchAllNotifications({ forceRefresh: true });
      setItems(result.items);
      setFetchedAt(result.fetchedAt);
      if (result.errors.length > 0) {
        setError(`${result.errors.length}개 소스 fetch 실패`);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setRefreshing(false);
    }
  }

  // 회사 필터 옵션
  const companyOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      if (!map.has(item.companyId)) map.set(item.companyId, item.companyName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [items]);

  // 필터링
  const filtered = useMemo(() => {
    let result = items;

    if (sourceFilter === "bookmarked") {
      result = result.filter((it) => isBookmarked(it.id));
    } else if (sourceFilter !== "all") {
      result = filterBySource(result, [sourceFilter]);
    }

    if (companyFilter !== "all") {
      result = filterByCompany(result, companyFilter);
    }

    if (readFilter === "unread") {
      result = result.filter((it) => !isRead(it.id));
    } else if (readFilter === "read") {
      result = result.filter((it) => isRead(it.id));
    }

    return result;
    // readVersion은 read/bookmark 토글 시 재계산용 의도적 의존
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, sourceFilter, companyFilter, readFilter, readVersion]);

  // 카운트
  const counts = useMemo(
    () => ({
      all: items.length,
      dart: items.filter((it) => it.source === "dart").length,
      naver: items.filter((it) => it.source === "naver").length,
      bookmarked: items.filter((it) => isBookmarked(it.id)).length,
      unread: items.filter((it) => !isRead(it.id)).length,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, readVersion],
  );

  // localStorage 접근은 mount 이후로 (SSR/CSR hydration 불일치 방지)
  const [watchlistCount, setWatchlistCount] = useState<number | null>(null);
  useEffect(() => {
    setWatchlistCount(watchlistStorage.getAll().length);
  }, []);

  return (
    <main className="max-w-4xl mx-auto px-4 py-6">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">
            알림 (Heads-up)
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            {watchlistCount !== null && (
              <>워치리스트 {watchlistCount}개 회사</>
            )}
            {watchlistCount !== null && fetchedAt && " · "}
            {fetchedAt && `마지막 갱신: ${formatRelativeTime(fetchedAt)}`}
            {error && (
              <span className="text-[var(--color-negative)] ml-2">
                ⚠ {error}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="shrink-0 px-3 py-1.5 text-sm rounded-md border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {refreshing ? "갱신 중..." : "새로고침"}
        </button>
      </header>

      {/* 소스 탭 */}
      <nav className="mb-4 flex gap-2 flex-wrap" role="tablist">
        <FilterTab
          label="전체"
          count={counts.all}
          active={sourceFilter === "all"}
          onClick={() => setSourceFilter("all")}
        />
        <FilterTab
          label="DART"
          count={counts.dart}
          active={sourceFilter === "dart"}
          onClick={() => setSourceFilter("dart")}
        />
        <FilterTab
          label="네이버"
          count={counts.naver}
          active={sourceFilter === "naver"}
          onClick={() => setSourceFilter("naver")}
        />
        <FilterTab
          label="북마크"
          count={counts.bookmarked}
          active={sourceFilter === "bookmarked"}
          onClick={() => setSourceFilter("bookmarked")}
        />
      </nav>

      {/* 2차 필터 */}
      <div className="mb-4 flex gap-4 flex-wrap items-center text-sm text-[var(--color-text-secondary)]">
        <div className="flex items-center gap-2">
          <label htmlFor="company-filter">회사:</label>
          <select
            id="company-filter"
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="border border-[var(--color-border)] rounded px-2 py-1 bg-[var(--color-canvas)] text-sm"
          >
            <option value="all">전체 ({companyOptions.length}개)</option>
            {companyOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <span>상태:</span>
          {(["all", "unread", "read"] as ReadFilter[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setReadFilter(s)}
              className={`px-2 py-1 text-xs rounded transition-colors ${
                readFilter === s
                  ? "bg-[var(--color-ink)] text-white"
                  : "hover:bg-[var(--color-surface)]"
              }`}
            >
              {s === "all"
                ? "전체"
                : s === "unread"
                  ? `안 읽음 (${counts.unread})`
                  : "읽음"}
            </button>
          ))}
        </div>
      </div>

      {/* 본문 */}
      {loading ? (
        <div className="py-20 text-center text-[var(--color-text-secondary)]">
          불러오는 중...
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-20 text-center text-[var(--color-text-secondary)]">
          {items.length === 0
            ? "알림이 없습니다. 워치리스트에 회사를 추가하세요."
            : "필터 조건에 맞는 알림이 없습니다."}
        </div>
      ) : (
        <>
          <ul role="list" className="space-y-2">
            {filtered.slice(0, displayLimit).map((item) => (
              <NotificationCard
                key={item.id}
                item={item}
                onChange={() => setReadVersion((v) => v + 1)}
              />
            ))}
          </ul>

          {filtered.length > displayLimit && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setDisplayLimit((v) => v + 30)}
                className="px-4 py-2 text-sm rounded-md border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] transition-colors"
              >
                더 보기 ({filtered.length - displayLimit}개 남음)
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

// ====== 서브 컴포넌트 ======

function FilterTab({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
        active
          ? "bg-[var(--color-ink)] text-white"
          : "border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]"
      }`}
    >
      {label}
      {count !== undefined && (
        <span className="ml-1.5 opacity-75">{count}</span>
      )}
    </button>
  );
}

function NotificationCard({
  item,
  onChange,
}: {
  item: NotificationItem;
  onChange: () => void;
}) {
  const readState = isRead(item.id);
  const bookmarkState = isBookmarked(item.id);

  function handleClick() {
    if (!readState) {
      markAsRead(item.id);
      onChange();
    }
  }

  function handleBookmark(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    toggleBookmark(item.id);
    onChange();
  }

  return (
    <li
      className={`rounded-md border transition-colors ${
        readState
          ? "bg-[var(--color-canvas)] border-[var(--color-border)]"
          : "bg-[var(--color-surface)] border-[var(--color-border)]"
      }`}
    >
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleClick}
        className="block p-4 hover:bg-[var(--color-surface)] transition-colors"
      >
        <div className="flex items-start gap-3">
          <span
            className="flex-shrink-0 w-2 h-2 rounded-full mt-2"
            style={{
              backgroundColor: readState
                ? "var(--color-border)"
                : "var(--color-accent)",
            }}
            aria-label={readState ? "읽음" : "안 읽음"}
          />

          <div className="flex-1 min-w-0">
            <div className="flex items-center flex-wrap gap-1.5 text-xs text-[var(--color-text-secondary)] mb-1">
              <span className="font-medium">
                {getSourceLabel(item.source)}
              </span>
              <span>·</span>
              <span>{item.companyName}</span>
              <span>·</span>
              <span>{formatRelativeTime(item.publishedAt)}</span>
              {item.meta?.pblntfTyName && (
                <>
                  <span>·</span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)]">
                    {item.meta.pblntfTyName}
                  </span>
                </>
              )}
              {item.meta?.publisher && (
                <>
                  <span>·</span>
                  <span>{item.meta.publisher}</span>
                </>
              )}
            </div>

            <h3
              className={`text-sm leading-snug ${
                readState
                  ? "text-[var(--color-text-secondary)]"
                  : "text-[var(--color-text-primary)] font-medium"
              }`}
            >
              {item.title}
            </h3>

            {item.meta?.snippet && (
              <p className="mt-1 text-xs text-[var(--color-text-secondary)] line-clamp-2 leading-relaxed">
                {item.meta.snippet}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleBookmark}
            className="flex-shrink-0 p-1 rounded hover:bg-[var(--color-surface)] transition-colors"
            aria-label={bookmarkState ? "북마크 해제" : "북마크"}
            aria-pressed={bookmarkState}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill={bookmarkState ? "var(--color-accent)" : "none"}
              stroke="currentColor"
              strokeWidth="2"
              className="text-[var(--color-text-secondary)]"
            >
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          </button>
        </div>
      </a>
    </li>
  );
}

function getSourceLabel(source: NotificationItem["source"]): string {
  switch (source) {
    case "dart":
      return "DART";
    case "naver":
      return "네이버";
    case "google":
      return "Google";
    default:
      return source;
  }
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return "방금 전";
  if (diffMin < 60) return `${diffMin}분 전`;
  if (diffHour < 24) return `${diffHour}시간 전`;
  if (diffDay < 7) return `${diffDay}일 전`;

  const m = date.getMonth() + 1;
  const d = date.getDate();
  return `${m}/${d}`;
}
