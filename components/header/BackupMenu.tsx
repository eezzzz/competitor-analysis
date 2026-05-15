"use client";

import { useEffect, useRef, useState } from "react";
import { Database } from "lucide-react";
import { downloadBackupFile } from "@/lib/storage/backup";
import { ImportConfirmModal } from "./ImportConfirmModal";

export function BackupMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 외부 클릭 감지 → 드롭다운 닫기
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [isOpen]);

  const handleExport = () => {
    setIsOpen(false);
    try {
      downloadBackupFile();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("백업 내보내기 실패:", err);
      alert(`백업 내보내기 실패: ${String(err)}`);
    }
  };

  const handleImportClick = () => {
    setIsOpen(false);
    fileInputRef.current?.click();
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // input value 비워서 같은 파일 재선택도 트리거되도록
    e.target.value = "";
    if (file) {
      setPendingFile(file);
    }
  };

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="p-2 rounded-md hover:bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
        aria-label="백업 메뉴"
        aria-expanded={isOpen}
      >
        <Database size={18} />
      </button>

      {isOpen && (
        <div
          className="absolute right-0 top-full mt-2 w-48 rounded-md border bg-[var(--color-canvas)] border-[var(--color-border)] shadow-lg z-50 overflow-hidden"
          role="menu"
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleExport}
            className="block w-full text-left px-3 py-2 text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] transition-colors"
          >
            백업 내보내기
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleImportClick}
            className="block w-full text-left px-3 py-2 text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-surface)] transition-colors border-t border-[var(--color-border)]"
          >
            백업 불러오기
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={handleFileSelected}
      />

      {pendingFile && (
        <ImportConfirmModal
          file={pendingFile}
          onClose={() => setPendingFile(null)}
        />
      )}
    </div>
  );
}
