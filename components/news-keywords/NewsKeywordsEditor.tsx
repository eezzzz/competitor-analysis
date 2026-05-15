"use client";

import { useEffect, useState } from "react";
import { getKeywords, setKeywords } from "@/lib/storage/news-keywords";

interface Props {
  companyId: string;
  companyName: string;
}

export function NewsKeywordsEditor({ companyId, companyName }: Props) {
  const [keywords, setKeywordsState] = useState<string[]>([]);
  const [merge, setMerge] = useState(true);
  const [input, setInput] = useState("");

  // SSR 안전: 빈 상태로 렌더 후 mount 시 storage 로드
  useEffect(() => {
    const v = getKeywords(companyId);
    setKeywordsState(v.keywords);
    setMerge(v.mergeWithAliases);
  }, [companyId]);

  function persist(nextKeywords: string[], nextMerge: boolean) {
    setKeywords(companyId, {
      keywords: nextKeywords,
      mergeWithAliases: nextMerge,
      updatedAt: new Date().toISOString(),
    });
  }

  function addKeyword(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (keywords.includes(trimmed)) {
      setInput(""); // 중복은 무시하되 입력칸은 클리어
      return;
    }
    const next = [...keywords, trimmed];
    setKeywordsState(next);
    persist(next, merge);
    setInput("");
  }

  function removeKeyword(k: string) {
    const next = keywords.filter((x) => x !== k);
    setKeywordsState(next);
    persist(next, merge);
  }

  function toggleMerge() {
    const next = !merge;
    setMerge(next);
    persist(keywords, next);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addKeyword(input);
    } else if (e.key === ",") {
      e.preventDefault();
      addKeyword(input);
    } else if (e.key === "Backspace" && input === "" && keywords.length > 0) {
      e.preventDefault();
      removeKeyword(keywords[keywords.length - 1]);
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value;
    // 쉼표가 입력되면 분리해서 토큰 추가 (paste 대응)
    if (v.includes(",")) {
      const parts = v.split(",");
      const tokens = parts.slice(0, -1); // 마지막은 미완료 입력으로 남김
      const remainder = parts[parts.length - 1];
      let curr = keywords;
      for (const t of tokens) {
        const trimmed = t.trim();
        if (trimmed && !curr.includes(trimmed)) {
          curr = [...curr, trimmed];
        }
      }
      if (curr !== keywords) {
        setKeywordsState(curr);
        persist(curr, merge);
      }
      setInput(remainder);
      return;
    }
    setInput(v);
  }

  return (
    <div className="space-y-2">
      <div className="text-xs text-[var(--color-text-secondary)]">
        뉴스 검색 키워드
      </div>
      <div className="text-[11px] text-[var(--color-text-secondary)]">
        여러 키워드를 추가하면 OR 조건으로 검색됩니다.
      </div>

      <div className="flex flex-wrap items-center gap-2 p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)]">
        {keywords.map((k) => (
          <span
            key={k}
            className="inline-flex items-center gap-1 bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] rounded-full px-3 py-1 text-sm"
          >
            {k}
            <button
              type="button"
              onClick={() => removeKeyword(k)}
              aria-label={`${k} 제거`}
              className="text-[var(--color-text-secondary)] hover:text-[var(--color-negative)] transition-colors"
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          value={input}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (input.trim()) addKeyword(input);
          }}
          placeholder={`${companyName} 외 추가 키워드`}
          className="flex-1 min-w-[160px] bg-transparent text-[var(--color-text-primary)] text-sm placeholder:text-[var(--color-text-secondary)] outline-none border-none py-1"
        />
      </div>

      <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={merge}
          onChange={toggleMerge}
          className="accent-[var(--color-accent)]"
        />
        회사명 별칭 매핑과 합쳐서 검색 (체크 해제 시 사용자 키워드만 사용)
      </label>
    </div>
  );
}
