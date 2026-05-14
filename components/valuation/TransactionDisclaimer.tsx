"use client";

import { useState } from "react";

export function TransactionDisclaimer() {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-block ml-2 align-middle">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-[var(--color-border)] text-[10px] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
        aria-label="거래 사례 valuation 한계"
      >
        i
      </button>
      {open && (
        <div className="absolute z-10 top-6 left-0 w-80 p-3 rounded-md bg-[var(--color-canvas)] border border-[var(--color-border)] shadow-md text-xs text-[var(--color-text-secondary)] space-y-1.5 leading-relaxed">
          <div className="font-semibold text-[var(--color-text-primary)] mb-1">
            거래 사례 valuation의 한계
          </div>
          <div>
            <span className="font-medium">Net Debt 시점:</span> 거래 시점이 아닌
            현재 시점 Net Debt 사용
          </div>
          <div>
            <span className="font-medium">Majority premium:</span> 경영권 거래
            여부 경고만 표시, 보정 X
          </div>
          <div>
            <span className="font-medium">Time value:</span> 거래 후 경과 기간에
            대한 가치 보정 없음
          </div>
          <div>
            <span className="font-medium">데이터 출처:</span> 사용자 수동 입력.
            회사 상세 페이지에서 추가/수정 가능.
          </div>
        </div>
      )}
    </span>
  );
}
