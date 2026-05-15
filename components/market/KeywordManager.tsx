"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { MarketKeyword } from "@/types/market-keyword";
import {
  createKeyword,
  deleteKeyword,
  isDisplayNameDuplicate,
  updateKeyword,
} from "@/lib/storage/market-keywords";
import { deleteEntry } from "@/lib/storage/market-news-cache";

interface Props {
  keywords: MarketKeyword[]; // 정렬된 목록 (부모가 listKeywordsSorted())
  onChange: () => void; // 부모 재로드 트리거
}

interface FormState {
  mode: "create" | "edit";
  editingId?: string;
  displayName: string;
  searchTerms: string[];
  input: string;
  error: string | null;
}

const EMPTY_FORM: FormState = {
  mode: "create",
  displayName: "",
  searchTerms: [],
  input: "",
  error: null,
};

export function KeywordManager({ keywords, onChange }: Props) {
  const [form, setForm] = useState<FormState | null>(null);

  function openCreate() {
    setForm({ ...EMPTY_FORM, mode: "create" });
  }

  function openEdit(kw: MarketKeyword) {
    setForm({
      mode: "edit",
      editingId: kw.id,
      displayName: kw.displayName,
      searchTerms: [...kw.searchTerms],
      input: "",
      error: null,
    });
  }

  function cancel() {
    setForm(null);
  }

  function addTerm(raw: string) {
    if (!form) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (form.searchTerms.includes(trimmed)) {
      setForm({ ...form, input: "" });
      return;
    }
    setForm({
      ...form,
      searchTerms: [...form.searchTerms, trimmed],
      input: "",
    });
  }

  function removeTerm(t: string) {
    if (!form) return;
    setForm({
      ...form,
      searchTerms: form.searchTerms.filter((x) => x !== t),
    });
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (!form) return;
    const v = e.target.value;
    // 쉼표 paste/입력 시 분리 처리
    if (v.includes(",")) {
      const parts = v.split(",");
      const tokens = parts.slice(0, -1);
      const remainder = parts[parts.length - 1];
      let curr = form.searchTerms;
      for (const t of tokens) {
        const trimmed = t.trim();
        if (trimmed && !curr.includes(trimmed)) {
          curr = [...curr, trimmed];
        }
      }
      setForm({ ...form, searchTerms: curr, input: remainder });
      return;
    }
    setForm({ ...form, input: v });
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!form) return;
    if (e.key === "Enter") {
      e.preventDefault();
      addTerm(form.input);
    } else if (e.key === ",") {
      e.preventDefault();
      addTerm(form.input);
    } else if (
      e.key === "Backspace" &&
      form.input === "" &&
      form.searchTerms.length > 0
    ) {
      e.preventDefault();
      removeTerm(form.searchTerms[form.searchTerms.length - 1]);
    }
  }

  function submit() {
    if (!form) return;
    const name = form.displayName.trim();
    if (!name) {
      setForm({ ...form, error: "표시명을 입력하세요." });
      return;
    }
    const excludeId = form.mode === "edit" ? form.editingId : undefined;
    if (isDisplayNameDuplicate(name, excludeId)) {
      setForm({ ...form, error: "이미 존재하는 표시명입니다." });
      return;
    }
    // 미확정 input이 남아있으면 함께 추가
    let terms = form.searchTerms;
    const pending = form.input.trim();
    if (pending && !terms.includes(pending)) {
      terms = [...terms, pending];
    }
    if (form.mode === "create") {
      createKeyword(name, terms);
    } else if (form.editingId) {
      updateKeyword(form.editingId, {
        displayName: name,
        searchTerms: terms,
      });
    }
    setForm(null);
    onChange();
  }

  function remove(kw: MarketKeyword) {
    const ok = window.confirm(
      `'${kw.displayName}' 키워드를 삭제할까요? 뉴스 캐시도 함께 삭제됩니다.`,
    );
    if (!ok) return;
    deleteEntry(kw.id);
    deleteKeyword(kw.id);
    onChange();
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold text-[var(--color-text-primary)]">
          키워드 관리
        </div>
        {form === null && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[var(--color-accent)] text-[var(--color-surface)] text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            <Plus size={14} />
            키워드 추가
          </button>
        )}
      </div>

      {form !== null && (
        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)] p-3 space-y-3">
          <div className="text-xs font-semibold text-[var(--color-text-secondary)]">
            {form.mode === "create" ? "새 키워드" : "키워드 편집"}
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] text-[var(--color-text-secondary)]">
              표시명
            </label>
            <input
              type="text"
              value={form.displayName}
              onChange={(e) =>
                setForm({ ...form, displayName: e.target.value, error: null })
              }
              placeholder="예: JKM 시장"
              className="w-full px-2.5 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] text-sm outline-none focus:border-[var(--color-accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] text-[var(--color-text-secondary)]">
              검색어 (Enter 또는 쉼표로 추가)
            </label>
            <div className="flex flex-wrap items-center gap-2 p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]">
              {form.searchTerms.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 bg-[var(--color-canvas)] text-[var(--color-text-primary)] border border-[var(--color-border)] rounded-full px-3 py-1 text-xs"
                >
                  {t}
                  <button
                    type="button"
                    onClick={() => removeTerm(t)}
                    aria-label={`${t} 제거`}
                    className="text-[var(--color-text-secondary)] hover:text-[var(--color-negative)] transition-colors"
                  >
                    ×
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={form.input}
                onChange={handleInputChange}
                onKeyDown={handleInputKeyDown}
                onBlur={() => {
                  if (form.input.trim()) addTerm(form.input);
                }}
                placeholder="검색어 입력"
                className="flex-1 min-w-[140px] bg-transparent text-[var(--color-text-primary)] text-sm placeholder:text-[var(--color-text-secondary)] outline-none border-none py-1"
              />
            </div>
          </div>

          {form.error && (
            <div className="text-xs text-[var(--color-negative)]">
              {form.error}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={submit}
              className="px-3 py-1.5 rounded-md bg-[var(--color-accent)] text-[var(--color-surface)] text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              저장
            </button>
            <button
              type="button"
              onClick={cancel}
              className="px-3 py-1.5 rounded-md border border-[var(--color-border)] text-[var(--color-text-secondary)] text-xs hover:bg-[var(--color-canvas)] transition-colors"
            >
              취소
            </button>
          </div>
        </div>
      )}

      <ul className="space-y-1.5">
        {keywords.length === 0 ? (
          <li className="text-xs text-[var(--color-text-secondary)] py-3 px-2">
            등록된 키워드가 없습니다.
          </li>
        ) : (
          keywords.map((kw) => (
            <li
              key={kw.id}
              className="flex items-start gap-2 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]"
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                  {kw.displayName}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {kw.searchTerms.length === 0 ? (
                    <span className="text-[11px] text-[var(--color-text-secondary)] italic">
                      검색어 미설정
                    </span>
                  ) : (
                    kw.searchTerms.map((t) => (
                      <span
                        key={t}
                        className="inline-block bg-[var(--color-canvas)] text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded-full px-2 py-0.5 text-[11px]"
                      >
                        {t}
                      </span>
                    ))
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(kw)}
                  aria-label={`${kw.displayName} 편집`}
                  className="p-1.5 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-accent)] hover:bg-[var(--color-canvas)] transition-colors"
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => remove(kw)}
                  aria-label={`${kw.displayName} 삭제`}
                  className="p-1.5 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-negative)] hover:bg-[var(--color-canvas)] transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
