"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { fetchAllNotifications } from "@/lib/notifications/service";
import {
  getLastViewedAt,
  isRead,
} from "@/lib/storage/notifications";
import type { NotificationItem } from "@/types/notification";

export function NotificationBell() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // 마운트 시 1회 fetch (캐시 우선)
  useEffect(() => {
    let cancelled = false;

    fetchAllNotifications()
      .then((result) => {
        if (cancelled) return;
        setItems(result.items);
        if (result.errors.length > 0) {
          setError(`${result.errors.length}개 소스 fetch 실패`);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // 외부 클릭 감지 → 드롭다운 닫기
  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // ESC 키로도 닫기
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  // 배지 카운트: lastViewedAt 이후의 새 알림 (처음 방문이면 전체)
  const lastViewedAt = getLastViewedAt();
  const newItemsCount = lastViewedAt
    ? items.filter((it) => it.publishedAt > lastViewedAt).length
    : items.length;

  const previewItems = items.slice(0, 5);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 rounded-md hover:bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
        aria-label={`알림 ${newItemsCount}건`}
        aria-expanded={open}
      >
        {/* 종 아이콘 (SVG inline) */}
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>

        {/* 배지 */}
        {!loading && newItemsCount > 0 && (
          <span
            className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 text-[10px] font-semibold text-white rounded-full flex items-center justify-center"
            style={{ backgroundColor: "var(--color-negative)" }}
          >
            {newItemsCount > 99 ? "99+" : newItemsCount}
          </span>
        )}
      </button>

      {/* 드롭다운 */}
      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-96 max-w-[calc(100vw-2rem)] rounded-md border bg-[var(--color-canvas)] border-[var(--color-border)] shadow-lg z-50"
          role="menu"
        >
          <header className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                알림
              </h3>
              {!loading && (
                <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                  {newItemsCount > 0
                    ? `${newItemsCount}개 신규 · 총 ${items.length}개`
                    : `총 ${items.length}개`}
                </p>
              )}
            </div>
          </header>

          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <div className="p-6 text-sm text-center text-[var(--color-text-secondary)]">
                불러오는 중...
              </div>
            ) : items.length === 0 ? (
              <div className="p-6 text-sm text-center text-[var(--color-text-secondary)]">
                {error
                  ? "알림을 불러오지 못했습니다."
                  : "새 알림이 없습니다."}
              </div>
            ) : (
              <ul role="list">
                {previewItems.map((item) => (
                  <NotificationPreviewItem
                    key={item.id}
                    item={item}
                    isNew={
                      lastViewedAt ? item.publishedAt > lastViewedAt : true
                    }
                  />
                ))}
              </ul>
            )}

            {error && items.length > 0 && (
              <div className="px-4 py-2 text-xs text-[var(--color-text-secondary)] border-t border-[var(--color-border)] bg-[var(--color-surface)]">
                ⚠ {error}
              </div>
            )}
          </div>

          <footer className="px-4 py-2 border-t border-[var(--color-border)] bg-[var(--color-surface)]">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="block text-center text-sm font-medium text-[var(--color-text-primary)] hover:text-[var(--color-accent)] transition-colors"
            >
              전체 보기 →
            </Link>
          </footer>
        </div>
      )}
    </div>
  );
}

function NotificationPreviewItem({
  item,
  isNew,
}: {
  item: NotificationItem;
  isNew: boolean;
}) {
  const readState = isRead(item.id);
  const sourceLabel = getSourceLabel(item.source);
  const relTime = formatRelativeTime(item.publishedAt);

  const showDot = isNew && !readState;

  return (
    <li className="border-b border-[var(--color-border)] last:border-b-0">
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block px-4 py-3 hover:bg-[var(--color-surface)] transition-colors"
      >
        <div className="flex items-start gap-2">
          {showDot ? (
            <span
              className="flex-shrink-0 w-2 h-2 rounded-full mt-1.5"
              style={{ backgroundColor: "var(--color-accent)" }}
              aria-label="새 알림"
            />
          ) : (
            <span className="flex-shrink-0 w-2 h-2 mt-1.5" />
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
              <span>{sourceLabel}</span>
              <span>·</span>
              <span className="truncate">{item.companyName}</span>
              <span>·</span>
              <span className="flex-shrink-0">{relTime}</span>
            </div>
            <p
              className={`mt-0.5 text-sm leading-snug ${
                readState
                  ? "text-[var(--color-text-secondary)]"
                  : "text-[var(--color-text-primary)]"
              }`}
            >
              {item.title}
            </p>
            {item.meta?.pblntfTyName && (
              <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] rounded bg-[var(--color-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border)]">
                {item.meta.pblntfTyName}
              </span>
            )}
          </div>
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
