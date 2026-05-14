"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import { useSelfCompany } from "@/contexts/CompanyContext";
import type { Company } from "@/lib/data-sources/types";

export default function SetupPage() {
  const router = useRouter();
  const { selfCompany, setSelfCompany } = useSelfCompany();
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Company[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Company | null>(selfCompany);

  const debounced = useDebouncedValue(query, 300);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = debounced.trim();
    if (!q) {
      setResults([]);
      return;
    }
    const ac = new AbortController();
    setLoading(true);
    fetch(`/api/search?q=${encodeURIComponent(q)}&limit=10`, {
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

  const choose = (c: Company) => {
    setSelected(c);
    setQuery(c.name);
    setOpen(false);
  };

  const register = () => {
    if (!selected) return;
    setSelfCompany(selected);
    router.push("/");
  };

  return (
    <div className="max-w-xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-bold mb-3">자사 등록</h1>
      <p className="text-text-secondary mb-10 leading-relaxed">
        분석의 기준이 될 본인 회사를 선택하세요. 나중에 설정에서 변경할 수
        있습니다.
      </p>

      <div ref={wrapRef} className="relative">
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected(null);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="회사명을 입력하세요"
          className="w-full h-14 px-5 text-lg rounded-lg bg-surface border border-border placeholder:text-text-secondary focus:outline-none focus:border-accent transition-colors"
        />

        {open && query.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1 bg-surface border border-border rounded-md shadow-lg overflow-hidden z-10">
            {loading && (
              <div className="px-4 py-3 text-sm text-text-secondary">
                검색 중...
              </div>
            )}
            {!loading && results.length === 0 && (
              <div className="px-4 py-3 text-sm text-text-secondary">
                검색 결과가 없습니다
              </div>
            )}
            {!loading && results.length > 0 && (
              <ul className="max-h-96 overflow-auto">
                {results.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        choose(c);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-canvas transition-colors"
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
          </div>
        )}
      </div>

      {selected && (
        <div className="mt-8 p-5 rounded-lg bg-surface border border-border">
          <div className="text-xs text-text-secondary mb-2">선택된 회사</div>
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="min-w-0">
              <div className="text-xl font-bold truncate">{selected.name}</div>
              {selected.nameEn && (
                <div className="text-sm text-text-secondary truncate">
                  {selected.nameEn}
                </div>
              )}
              <div className="mt-2 text-xs text-text-secondary flex items-center gap-3">
                <span>국가: {selected.country}</span>
                {selected.ticker && <span>티커: {selected.ticker}</span>}
                <span>{selected.isListed ? "상장" : "비상장"}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={register}
            className="w-full h-11 rounded-md bg-accent text-canvas font-bold hover:bg-accent-hover transition-colors"
          >
            이 회사로 등록
          </button>
        </div>
      )}

      <div className="mt-10 text-center">
        <Link
          href="/?skipSetup=1"
          className="text-sm text-text-secondary hover:text-accent"
        >
          건너뛰기
        </Link>
      </div>
    </div>
  );
}
