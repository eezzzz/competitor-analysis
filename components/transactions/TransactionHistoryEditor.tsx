"use client";

import { useEffect, useState } from "react";
import type { TransactionRecord } from "@/types/transaction";
import {
  addTransaction,
  deleteTransaction,
  getTransactions,
  updateTransaction,
} from "@/lib/storage/transactions";
import { formatKrw, isWithin5Years } from "@/lib/utils/format";

interface Props {
  companyId: string;
}

interface FormState {
  transactionDate: string;
  stakePct: string;
  transactionValueKrw: string;
  counterparty: string;
  note: string;
}

const EMPTY_FORM: FormState = {
  transactionDate: "",
  stakePct: "",
  transactionValueKrw: "",
  counterparty: "",
  note: "",
};

const INPUT_CLASS =
  "border border-[var(--color-border)] rounded px-3 py-2 bg-[var(--color-canvas)] text-sm w-full";
const LABEL_CLASS =
  "text-xs text-[var(--color-text-secondary)] block mb-1";

export function TransactionHistoryEditor({ companyId }: Props) {
  const [list, setList] = useState<TransactionRecord[]>([]);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setList(getTransactions(companyId));
  }, [companyId]);

  const refresh = () => setList(getTransactions(companyId));

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setError(null);
  };

  const startCreate = () => {
    resetForm();
    setOpen(true);
  };

  const startEdit = (tx: TransactionRecord) => {
    setEditingId(tx.id);
    setError(null);
    setForm({
      transactionDate: tx.transactionDate,
      stakePct: String(tx.stakePct),
      transactionValueKrw: String(tx.transactionValueKrw),
      counterparty: tx.counterparty ?? "",
      note: tx.note ?? "",
    });
    setOpen(true);
  };

  const cancel = () => {
    setOpen(false);
    resetForm();
  };

  const validate = (): {
    ok: boolean;
    message?: string;
    parsed?: {
      transactionDate: string;
      stakePct: number;
      transactionValueKrw: number;
      counterparty?: string;
      note?: string;
    };
  } => {
    if (!form.transactionDate) {
      return { ok: false, message: "거래일자를 입력하세요." };
    }
    const d = new Date(form.transactionDate);
    if (Number.isNaN(d.getTime())) {
      return { ok: false, message: "거래일자 형식이 올바르지 않습니다." };
    }
    const today = new Date();
    today.setHours(23, 59, 59, 999); // 오늘 자정까지 허용
    if (d > today) {
      return { ok: false, message: "거래일자는 오늘 이후일 수 없습니다." };
    }
    const stake = Number(form.stakePct);
    if (!Number.isFinite(stake) || stake <= 0 || stake > 100) {
      return {
        ok: false,
        message: "지분율은 0 초과 100 이하여야 합니다.",
      };
    }
    const value = Number(form.transactionValueKrw);
    if (!Number.isFinite(value) || value <= 0) {
      return { ok: false, message: "거래 금액은 0보다 커야 합니다." };
    }
    return {
      ok: true,
      parsed: {
        transactionDate: form.transactionDate,
        stakePct: stake,
        transactionValueKrw: value,
        counterparty: form.counterparty.trim() || undefined,
        note: form.note.trim() || undefined,
      },
    };
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = validate();
    if (!result.ok || !result.parsed) {
      setError(result.message ?? "입력값을 확인하세요.");
      return;
    }
    if (editingId) {
      updateTransaction(companyId, editingId, result.parsed);
    } else {
      addTransaction(companyId, result.parsed);
    }
    refresh();
    setOpen(false);
    resetForm();
  };

  const handleDelete = (tx: TransactionRecord) => {
    const label = `${tx.transactionDate} (${tx.stakePct.toFixed(2)}%)`;
    if (!confirm(`이 거래를 삭제하시겠습니까?\n${label}`)) return;
    deleteTransaction(companyId, tx.id);
    if (editingId === tx.id) {
      setOpen(false);
      resetForm();
    }
    refresh();
  };

  // 최신순 정렬
  const sorted = [...list].sort((a, b) =>
    b.transactionDate.localeCompare(a.transactionDate),
  );

  // 거래금액 라이브 환산 표시
  const valueNum = Number(form.transactionValueKrw);
  const valuePreview =
    form.transactionValueKrw && Number.isFinite(valueNum) && valueNum > 0
      ? formatKrw(valueNum)
      : null;

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <section className="mt-8 pt-6 border-t border-[var(--color-border)]">
      <header className="mb-4">
        <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
          지분 거래 이력
        </h2>
        <p className="text-xs text-[var(--color-text-secondary)] mt-1">
          최근 5년 이내 거래는 상대가치평가에 자동 반영됩니다.
        </p>
      </header>

      {!open && (
        <button
          type="button"
          onClick={startCreate}
          className="bg-[var(--color-ink)] text-white px-3 py-1.5 rounded text-sm"
        >
          + 거래 추가
        </button>
      )}

      {open && (
        <form
          onSubmit={submit}
          className="mt-2 p-4 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label>
              <span className={LABEL_CLASS}>거래일자</span>
              <input
                type="date"
                required
                max={todayStr}
                value={form.transactionDate}
                onChange={(e) =>
                  setForm({ ...form, transactionDate: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </label>
            <label>
              <span className={LABEL_CLASS}>거래 지분율 (%)</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max="100"
                required
                value={form.stakePct}
                onChange={(e) =>
                  setForm({ ...form, stakePct: e.target.value })
                }
                placeholder="예: 49.9"
                className={INPUT_CLASS}
              />
            </label>
            <label className="md:col-span-2">
              <span className={LABEL_CLASS}>거래 금액 (원)</span>
              <input
                type="number"
                step="1"
                min="1"
                required
                value={form.transactionValueKrw}
                onChange={(e) =>
                  setForm({ ...form, transactionValueKrw: e.target.value })
                }
                placeholder="예: 1200000000000 (1.2조)"
                className={INPUT_CLASS}
              />
              {valuePreview && (
                <span className="text-xs text-[var(--color-text-secondary)] mt-1 block">
                  자동 환산: {valuePreview}
                </span>
              )}
            </label>
            <label>
              <span className={LABEL_CLASS}>거래 상대방 (선택)</span>
              <input
                type="text"
                value={form.counterparty}
                onChange={(e) =>
                  setForm({ ...form, counterparty: e.target.value })
                }
                placeholder="예: KKR → SK E&S"
                className={INPUT_CLASS}
              />
            </label>
            <label>
              <span className={LABEL_CLASS}>메모 (선택)</span>
              <input
                type="text"
                value={form.note}
                onChange={(e) =>
                  setForm({ ...form, note: e.target.value })
                }
                placeholder="예: Rich Yield 펀드 매각"
                className={INPUT_CLASS}
              />
            </label>
          </div>

          {error && (
            <p className="mt-3 text-sm text-[var(--color-negative)]">
              {error}
            </p>
          )}

          <div className="flex gap-2 mt-3">
            <button
              type="submit"
              className="bg-[var(--color-ink)] text-white px-3 py-1.5 rounded text-sm"
            >
              저장
            </button>
            <button
              type="button"
              onClick={cancel}
              className="border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] px-3 py-1.5 rounded text-sm"
            >
              취소
            </button>
          </div>
        </form>
      )}

      {sorted.length === 0 ? (
        <p className="text-sm text-[var(--color-text-secondary)] mt-4">
          등록된 거래 이력이 없습니다.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[var(--color-text-secondary)] text-left">
                <th className="py-2 px-3 font-normal">거래일자</th>
                <th className="py-2 px-3 font-normal text-right">지분율</th>
                <th className="py-2 px-3 font-normal text-right">거래금액</th>
                <th className="py-2 px-3 font-normal">상대방</th>
                <th className="py-2 px-3 font-normal">메모</th>
                <th className="py-2 px-3 font-normal w-32"></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((tx, i) => {
                const isOld = !isWithin5Years(tx.transactionDate);
                const rowBg = i % 2 === 1 ? "bg-[var(--color-surface)]" : "";
                return (
                  <tr
                    key={tx.id}
                    className={`${rowBg} ${isOld ? "opacity-50" : ""}`}
                  >
                    <td className="py-2 px-3 whitespace-nowrap">
                      {tx.transactionDate}
                      {isOld && (
                        <span className="ml-1.5 text-[10px] px-1 py-0.5 rounded bg-[var(--color-border)] text-[var(--color-text-secondary)]">
                          5년 외
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {tx.stakePct.toFixed(2)}%
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatKrw(tx.transactionValueKrw)}
                    </td>
                    <td className="py-2 px-3">{tx.counterparty ?? "—"}</td>
                    <td className="py-2 px-3">{tx.note ?? "—"}</td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEdit(tx)}
                        className="text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] mr-2"
                      >
                        수정
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(tx)}
                        className="text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      >
                        삭제
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
