"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import { useSelfCompany } from "@/contexts/CompanyContext";
import type { Company } from "@/lib/data-sources/types";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { BackupMenu } from "@/components/header/BackupMenu";

export function Header() {
  const router = useRouter();
  const { selfCompany, isHydrated } = useSelfCompany();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Company[]>([]);
  const [loading, setLoading] = useState(false);

  const debounced = useDebouncedValue(query, 300);

  useEffect(() => {
    const q = debounced.trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }
    const ac = new AbortController();
    setLoading(true);
    fetch(`/api/search?q=${encodeURIComponent(q)}&limit=5`, {
      signal: ac.signal,
    })
      .then((res) => res.json())
      .then((data) => setResults((data.companies as Company[]) ?? []))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setResults([]);
      })
      .finally(() => setLoading(false));
    return () => ac.abort();
  }, [debounced]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const goToFullResults = () => {
    if (!query.trim()) return;
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
    setOpen(false);
  };

  const selectCompany = (id: string) => {
    router.push(`/company/${id}`);
    setOpen(false);
    setQuery("");
  };

  const showDropdown = open && query.trim().length > 0;

  return (
    <header className="h-[60px] shrink-0 border-b border-border bg-surface flex items-center justify-between px-6 relative z-10">
      <div className="flex items-center gap-6">
        <Link href="/" className="text-lg font-bold tracking-tight">
          경쟁사 분석 도구
        </Link>
        <div ref={wrapRef} className="relative hidden md:block w-80">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter") goToFullResults();
              if (e.key === "Escape") setOpen(false);
            }}
            placeholder="회사 빠른 검색"
            className="w-full h-9 px-3 rounded-md bg-canvas border border-border text-sm placeholder:text-text-secondary focus:outline-none focus:border-accent transition-colors"
          />
          {showDropdown && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-surface border border-border rounded-md shadow-lg overflow-hidden">
              {loading && (
                <div className="px-3 py-2 text-sm text-text-secondary">
                  검색 중...
                </div>
              )}
              {!loading && results.length === 0 && (
                <div className="px-3 py-2 text-sm text-text-secondary">
                  검색 결과가 없습니다
                </div>
              )}
              {!loading && results.length > 0 && (
                <ul>
                  {results.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectCompany(c.id);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-canvas transition-colors"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-bold truncate">
                              {c.name}
                            </div>
                            {c.nameEn && (
                              <div className="text-xs text-text-secondary truncate">
                                {c.nameEn}
                              </div>
                            )}
                          </div>
                          {c.ticker && (
                            <span className="text-xs font-mono text-text-secondary shrink-0">
                              {c.ticker}
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  goToFullResults();
                }}
                className="w-full px-3 py-2 text-sm text-accent hover:bg-canvas border-t border-border text-left"
              >
                모든 결과 보기 →
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <BackupMenu />
        <NotificationBell />
        <div className="text-sm text-text-secondary">
          자사:{" "}
          {!isHydrated ? (
            <span className="text-text-secondary">로딩 중...</span>
          ) : selfCompany ? (
            <Link
              href="/setup"
              className="text-text-primary font-bold hover:text-accent"
            >
              {selfCompany.name}
            </Link>
          ) : (
            <Link
              href="/setup"
              className="text-accent font-bold hover:underline"
            >
              [등록하기]
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
