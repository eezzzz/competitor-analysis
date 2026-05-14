"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import type { Company } from "@/lib/data-sources/types";
import { useWatchlist } from "@/lib/storage/watchlist";
import { ValueChainTagBadges } from "@/components/tags/ValueChainTagBadges";

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; companies: Company[] }
  | { status: "error"; message: string };

export default function SearchPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [listedOnly, setListedOnly] = useState(false);
  const { isInWatchlist, toggle } = useWatchlist();
  const [state, setState] = useState<SearchState>({ status: "idle" });

  const debouncedQuery = useDebouncedValue(query, 300);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (!q) {
      setState({ status: "idle" });
      return;
    }
    const ac = new AbortController();
    setState({ status: "loading" });
    const url = `/api/search?q=${encodeURIComponent(q)}&listed=${listedOnly}&limit=50`;
    fetch(url, { signal: ac.signal })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "검색 실패");
        return data.companies as Company[];
      })
      .then((companies) => setState({ status: "ready", companies }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        const message = err instanceof Error ? err.message : String(err);
        setState({ status: "error", message });
      });
    return () => ac.abort();
  }, [debouncedQuery, listedOnly]);


  return (
    <div className="max-w-4xl mx-auto px-6 py-10">
      <h1 className="text-2xl font-bold mb-6">회사 검색</h1>

      <div className="space-y-3">
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="회사명, 영문명, 종목코드로 검색"
          className="w-full h-14 px-5 text-lg rounded-lg bg-surface border border-border placeholder:text-text-secondary focus:outline-none focus:border-accent transition-colors"
        />
        <label className="inline-flex items-center gap-2 text-sm text-text-secondary cursor-pointer select-none">
          <input
            type="checkbox"
            checked={listedOnly}
            onChange={(e) => setListedOnly(e.target.checked)}
            className="accent-accent"
          />
          상장사만 보기
        </label>
      </div>

      <div className="mt-8">
        {state.status === "idle" && (
          <p className="text-text-secondary text-center py-12">
            검색어를 입력하세요
          </p>
        )}
        {state.status === "loading" && (
          <p className="text-text-secondary text-center py-12">검색 중...</p>
        )}
        {state.status === "error" && (
          <p className="text-negative text-center py-12">{state.message}</p>
        )}
        {state.status === "ready" && state.companies.length === 0 && (
          <p className="text-text-secondary text-center py-12">
            검색 결과가 없습니다
          </p>
        )}
        {state.status === "ready" && state.companies.length > 0 && (
          <ul className="space-y-2">
            {state.companies.map((c) => (
              <li key={c.id}>
                <CompanyCard
                  company={c}
                  favorite={isInWatchlist(c.id)}
                  onToggleFavorite={() => toggle(c)}
                  onOpen={() => router.push(`/company/${c.id}`)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function CompanyCard({
  company,
  favorite,
  onToggleFavorite,
  onOpen,
}: {
  company: Company;
  favorite: boolean;
  onToggleFavorite: () => void;
  onOpen: () => void;
}) {
  return (
    <div
      onClick={onOpen}
      className="flex items-center gap-4 px-5 py-4 rounded-lg bg-surface border border-border hover:bg-canvas hover:border-accent transition-colors cursor-pointer"
    >
      <div className="flex-1 min-w-0">
        <div className="text-base font-bold truncate">{company.name}</div>
        {company.nameEn && (
          <div className="text-sm text-text-secondary truncate">
            {company.nameEn}
          </div>
        )}
        <div className="mt-1">
          <ValueChainTagBadges companyId={company.id} size="xs" />
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {company.ticker && (
          <span className="text-sm font-mono text-text-secondary">
            {company.ticker}
          </span>
        )}
        <span
          className={`text-xs px-2 py-0.5 rounded-full ${
            company.isListed
              ? "bg-positive/30 text-text-primary"
              : "bg-border text-text-secondary"
          }`}
        >
          {company.isListed ? "상장" : "비상장"}
        </span>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        aria-label={favorite ? "워치리스트에서 제거" : "워치리스트에 추가"}
        className="shrink-0 p-2 rounded-md hover:bg-border transition-colors"
      >
        <Star
          size={20}
          className={favorite ? "text-accent" : "text-text-secondary"}
          fill={favorite ? "currentColor" : "none"}
        />
      </button>
    </div>
  );
}
