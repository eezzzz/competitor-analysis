"use client";

import { useEffect, useRef, useState } from "react";
import { FolderOpen, Trash2, Edit3, Download } from "lucide-react";
import {
  createGroup,
  deleteGroup,
  isNameDuplicate,
  listGroupsSorted,
  updateGroup,
} from "@/lib/storage/peer-groups";
import type { PeerGroup } from "@/types/peer-group";

interface Props {
  selectedCompanyIds: string[];
  onLoadGroup: (companyIds: string[]) => void;
}

function formatRelativeDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDay = Math.floor(diffMs / 86400000);
  if (diffDay < 1) return "오늘";
  if (diffDay < 7) return `${diffDay}일 전`;
  return d.toISOString().slice(0, 10);
}

export function GroupManagerDropdown({
  selectedCompanyIds,
  onLoadGroup,
}: Props) {
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<PeerGroup[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<{
    text: string;
    kind: "ok" | "err";
  } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  function refreshGroups() {
    setGroups(listGroupsSorted());
  }

  useEffect(() => {
    if (!open) return;
    refreshGroups();
  }, [open]);

  // 외부 클릭 감지
  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setMessage(null);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const trimmedName = name.trim();
  const canSave =
    selectedCompanyIds.length > 0 &&
    trimmedName.length > 0 &&
    !isNameDuplicate(trimmedName);

  function flash(text: string, kind: "ok" | "err") {
    setMessage({ text, kind });
    setTimeout(() => setMessage(null), 2500);
  }

  function handleSave() {
    if (!canSave) return;
    try {
      createGroup(trimmedName, selectedCompanyIds);
      setName("");
      refreshGroups();
      flash(`"${trimmedName}" 저장됨`, "ok");
    } catch (err) {
      flash(`저장 실패: ${String(err)}`, "err");
    }
  }

  function handleLoad(group: PeerGroup) {
    onLoadGroup(group.companyIds);
    setOpen(false);
    setMessage(null);
  }

  function handleRename(group: PeerGroup) {
    const next = window.prompt(
      `"${group.name}" 그룹의 새 이름을 입력하세요`,
      group.name,
    );
    if (next === null) return; // 취소
    const trimmed = next.trim();
    if (!trimmed) return;
    if (trimmed === group.name) return;
    if (isNameDuplicate(trimmed, group.id)) {
      flash("이미 존재하는 이름입니다", "err");
      return;
    }
    updateGroup(group.id, { name: trimmed });
    refreshGroups();
    flash("이름 변경됨", "ok");
  }

  function handleDelete(group: PeerGroup) {
    if (!window.confirm(`'${group.name}' 그룹을 삭제할까요?`)) return;
    deleteGroup(group.id);
    refreshGroups();
    flash("삭제됨", "ok");
  }

  const duplicateWarning =
    trimmedName.length > 0 && isNameDuplicate(trimmedName);

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-bold bg-surface border border-border text-text-primary hover:bg-canvas transition-colors"
        aria-expanded={open}
      >
        <FolderOpen size={14} />
        그룹 관리
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-96 max-w-[calc(100vw-2rem)] rounded-md border bg-[var(--color-canvas)] border-[var(--color-border)] shadow-lg z-50"
          role="menu"
        >
          {/* 상단: 현재 선택 저장 */}
          <section className="p-3 border-b border-[var(--color-border)]">
            <div className="text-xs font-semibold text-[var(--color-text-primary)] mb-2">
              현재 선택 저장 ({selectedCompanyIds.length}개)
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canSave) handleSave();
                }}
                placeholder="예: LNG Midstream KR"
                className="flex-1 px-2 py-1.5 text-sm rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] outline-none focus:border-[var(--color-accent)]"
              />
              <button
                type="button"
                onClick={handleSave}
                disabled={!canSave}
                className="px-3 py-1.5 text-sm rounded font-bold bg-[var(--color-ink)] text-white disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
              >
                저장
              </button>
            </div>
            {duplicateWarning && (
              <div className="mt-1 text-xs text-[var(--color-negative)]">
                이미 존재하는 이름입니다
              </div>
            )}
            {selectedCompanyIds.length === 0 && (
              <div className="mt-1 text-xs text-[var(--color-text-secondary)]">
                회사를 1개 이상 선택해야 저장할 수 있습니다
              </div>
            )}
            {message && (
              <div
                className={`mt-1 text-xs ${
                  message.kind === "ok"
                    ? "text-[var(--color-accent)]"
                    : "text-[var(--color-negative)]"
                }`}
              >
                {message.text}
              </div>
            )}
          </section>

          {/* 하단: 저장된 그룹 목록 */}
          <section className="max-h-80 overflow-y-auto">
            <div className="px-3 py-2 text-xs font-semibold text-[var(--color-text-primary)] border-b border-[var(--color-border)] bg-[var(--color-surface)]">
              저장된 그룹 ({groups.length}개)
            </div>
            {groups.length === 0 ? (
              <div className="p-4 text-sm text-center text-[var(--color-text-secondary)]">
                저장된 그룹이 없습니다
              </div>
            ) : (
              <ul role="list">
                {groups.map((g) => (
                  <li
                    key={g.id}
                    className="px-3 py-2 border-b border-[var(--color-border)] last:border-b-0 hover:bg-[var(--color-surface)] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                          {g.name}
                        </div>
                        <div className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                          {g.companyIds.length}개 · {formatRelativeDate(g.updatedAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoad(g)}
                          title="불러오기"
                          className="p-1.5 rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-canvas)] hover:text-[var(--color-text-primary)] transition-colors"
                          aria-label={`${g.name} 불러오기`}
                        >
                          <Download size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRename(g)}
                          title="이름 변경"
                          className="p-1.5 rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-canvas)] hover:text-[var(--color-text-primary)] transition-colors"
                          aria-label={`${g.name} 이름 변경`}
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(g)}
                          title="삭제"
                          className="p-1.5 rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-canvas)] hover:text-[var(--color-negative)] transition-colors"
                          aria-label={`${g.name} 삭제`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
