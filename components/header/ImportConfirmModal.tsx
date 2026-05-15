"use client";

import { useEffect, useState } from "react";
import {
  BackupValidationError,
  downloadBackupFile,
  importBackup,
} from "@/lib/storage/backup";

interface Props {
  file: File;
  onClose: () => void;
}

interface FilePreview {
  exportedAt: string | null;
  version: number | null;
  parseError: string | null;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function ImportConfirmModal({ file, onClose }: Props) {
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 미리 한 번 파싱해서 메타 정보 추출 (실패해도 모달은 유지)
  useEffect(() => {
    let cancelled = false;
    file.text().then(
      (text) => {
        if (cancelled) return;
        try {
          const parsed = JSON.parse(text) as Record<string, unknown>;
          setPreview({
            exportedAt:
              typeof parsed.exportedAt === "string" ? parsed.exportedAt : null,
            version:
              typeof parsed.version === "number" ? parsed.version : null,
            parseError: null,
          });
        } catch (err) {
          setPreview({
            exportedAt: null,
            version: null,
            parseError: `미리보기 파싱 실패: ${String(err)}`,
          });
        }
      },
      (err) => {
        if (cancelled) return;
        setPreview({
          exportedAt: null,
          version: null,
          parseError: `파일 읽기 실패: ${String(err)}`,
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [file]);

  // ESC 키로 닫기
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose, submitting]);

  const handleExportFirst = () => {
    try {
      downloadBackupFile();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("현재 상태 내보내기 실패:", err);
    }
  };

  const handleOverwrite = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await importBackup(file);
      alert("복원 완료. 새로고침합니다.");
      window.location.reload();
    } catch (err) {
      const message =
        err instanceof BackupValidationError
          ? err.message
          : `복원 실패: ${String(err)}`;
      setError(message);
      setSubmitting(false);
    }
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget && !submitting) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onMouseDown={handleBackdropClick}
    >
      <div className="w-full max-w-md rounded-lg border bg-[var(--color-canvas)] border-[var(--color-border)] shadow-xl">
        <header className="px-5 py-4 border-b border-[var(--color-border)]">
          <h2
            id="import-modal-title"
            className="text-base font-semibold text-[var(--color-text-primary)]"
          >
            백업 불러오기
          </h2>
        </header>

        <div className="px-5 py-4 space-y-4">
          <p className="text-sm text-[var(--color-text-primary)]">
            현재 데이터가 모두 덮어쓰여집니다. 진행 전에 현재 상태를 먼저
            내보내 두는 것을 권장합니다.
          </p>

          <div className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs text-[var(--color-text-secondary)] space-y-1">
            <div>
              <span className="font-medium text-[var(--color-text-primary)]">
                파일명:
              </span>{" "}
              {file.name}
            </div>
            <div>
              <span className="font-medium text-[var(--color-text-primary)]">
                크기:
              </span>{" "}
              {formatBytes(file.size)}
            </div>
            {preview === null && <div>미리보기 로드 중...</div>}
            {preview?.exportedAt && (
              <div>
                <span className="font-medium text-[var(--color-text-primary)]">
                  생성 시각:
                </span>{" "}
                {preview.exportedAt}
              </div>
            )}
            {preview?.version !== null && preview?.version !== undefined && (
              <div>
                <span className="font-medium text-[var(--color-text-primary)]">
                  스키마 버전:
                </span>{" "}
                v{preview.version}
              </div>
            )}
            {preview?.parseError && (
              <div className="text-[var(--color-negative)] pt-1">
                ⚠ {preview.parseError}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded border border-[var(--color-negative)] bg-[var(--color-surface)] p-3 text-sm text-[var(--color-negative)]">
              {error}
            </div>
          )}
        </div>

        <footer className="px-5 py-3 border-t border-[var(--color-border)] flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={handleExportFirst}
            disabled={submitting}
            className="px-3 py-1.5 text-sm rounded border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            현재 상태 먼저 내보내기
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-3 py-1.5 text-sm rounded border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleOverwrite}
            disabled={submitting}
            className="px-3 py-1.5 text-sm rounded text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
            style={{ backgroundColor: "var(--color-negative)" }}
          >
            {submitting ? "복원 중..." : "덮어쓰기"}
          </button>
        </footer>
      </div>
    </div>
  );
}
