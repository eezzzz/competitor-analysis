"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import type { Company } from "@/lib/data-sources/types";

interface Props {
  open: boolean;
  onClose: () => void;
  onSelect: (company: Company) => void;
  alreadyAddedIds: Set<string>;
}

export function CompanySearchModal({
  open,
  onClose,
  onSelect,
  alreadyAddedIds,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Company[]>([]);
  const [loading, setLoading] = useState(false);

  const debounced = useDebouncedValue(query, 300);

  useEffect(() => {
    if (open) {
      setQuery("");
      setResults([]);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = debounced.trim();
    if (!q) {
      setResults([]);
      return;
    }
    const ac = new AbortController();
    setLoading(true);
    fetch(`/api/search?q=${encodeURIComponent(q)}&limit=20`, {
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
  }, [debounced, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/30 flex items-start justify-center pt-24 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-canvas rounded-lg shadow-xl border border-border overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
          <Search size={18} className="text-text-secondary" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="회사명, 영문명, 종목코드 검색"
            className="flex-1 bg-transparent outline-none text-base placeholder:text-text-secondary"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-surface"
            aria-label="닫기"
          >
            <X size={16} className="text-text-secondary" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto">
          {!query.trim() && (
            <div className="p-6 text-center text-sm text-text-secondary">
              검색어를 입력하세요
            </div>
          )}
          {query.trim() && loading && (
            <div className="p-6 text-center text-sm text-text-secondary">
              검색 중...
            </div>
          )}
          {query.trim() && !loading && results.length === 0 && (
            <div className="p-6 text-center text-sm text-text-secondary">
              검색 결과가 없습니다
            </div>
          )}
          {results.length > 0 && (
            <ul className="py-1">
              {results.map((c) => {
                const added = alreadyAddedIds.has(c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      disabled={added}
                      onClick={() => {
                        if (added) return;
                        onSelect(c);
                      }}
                      className={`w-full text-left px-4 py-2.5 transition-colors ${
                        added
                          ? "opacity-50 cursor-not-allowed"
                          : "hover:bg-surface cursor-pointer"
                      }`}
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
                        <div className="flex items-center gap-2 shrink-0">
                          {c.ticker && (
                            <span className="text-xs font-mono text-text-secondary">
                              {c.ticker}
                            </span>
                          )}
                          {added && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-positive/30 text-text-primary">
                              추가됨
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
