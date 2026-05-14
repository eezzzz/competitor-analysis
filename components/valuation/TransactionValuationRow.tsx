"use client";

import type { TransactionValuationResult } from "@/lib/valuation/transaction-valuation";
import type { ValuationLabel } from "@/lib/valuation/relative-valuation";
import { formatKrw } from "@/lib/utils/format";

// 기존 page.tsx의 LABEL_TEXT와 동일한 표기 (시각적 일관성)
const LABEL_TO_KO: Record<ValuationLabel, string> = {
  very_undervalued: "🟢 매우 저평가",
  undervalued: "🟢 저평가",
  fair: "⚪ 적정",
  overvalued: "🔴 고평가",
  very_overvalued: "🔴 매우 고평가",
};

function labelClass(label: ValuationLabel): string {
  const isOver = label === "overvalued" || label === "very_overvalued";
  const isUnder = label === "undervalued" || label === "very_undervalued";
  const isExtreme =
    label === "very_overvalued" || label === "very_undervalued";

  const color = isOver
    ? "text-[var(--color-negative)]"
    : isUnder
      ? "text-[var(--color-accent)]"
      : "text-[var(--color-text-secondary)]";

  return `${color}${isExtreme ? " font-bold" : ""}`;
}

function gapColorClass(gap: number): string {
  if (!Number.isFinite(gap)) return "text-[var(--color-text-secondary)]";
  if (Math.abs(gap) < 0.1) return "text-[var(--color-text-secondary)]";
  return gap >= 0
    ? "text-[var(--color-negative)]"
    : "text-[var(--color-accent)]";
}

function formatGapPct(gap: number): string {
  if (!Number.isFinite(gap)) return "—";
  const pct = gap * 100;
  const sign = pct >= 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

export function TransactionValuationRow({
  tx,
}: {
  tx: TransactionValuationResult;
}) {
  return (
    <tr className="border-t border-border hover:bg-canvas/40 transition-colors">
      {/* 1. Multiple 컬럼 — 라벨 + 메타 모두 압축 */}
      <td className="px-4 py-3 align-top">
        <div className="text-sm font-bold text-text-primary">
          지분 거래 ({tx.transactionDate})
        </div>
        <div className="text-[10px] text-text-secondary mt-0.5 space-x-1.5">
          <span>지분 {tx.stakePct.toFixed(2)}%</span>
          <span>·</span>
          <span>거래가 {formatKrw(tx.transactionValueKrw)}</span>
          {tx.counterparty && (
            <>
              <span>·</span>
              <span>{tx.counterparty}</span>
            </>
          )}
        </div>
        {tx.note && (
          <div className="text-[10px] text-text-secondary mt-0.5 italic">
            메모: {tx.note}
          </div>
        )}
        {tx.hasMajorityPremiumWarning && (
          <div className="text-[10px] text-[var(--color-negative)] mt-1">
            ⚠ 50% 이상 지분 거래 — 경영권 프리미엄 포함 가능
          </div>
        )}
        {tx.yearsAgo >= 2 && (
          <div className="text-[10px] text-text-secondary mt-0.5">
            거래 후 {tx.yearsAgo.toFixed(1)}년 경과 — 시점 차이 유의
          </div>
        )}
      </td>

      {/* 2. Peer 대푯값 — 거래는 단일 데이터 포인트 */}
      <td className="px-3 py-3 text-right text-text-secondary align-top">—</td>

      {/* 3. 대상 값 — 해당 없음 */}
      <td className="px-3 py-3 text-right text-text-secondary align-top">—</td>

      {/* 4. 이론 EV */}
      <td className="px-3 py-3 text-right font-mono tabular-nums align-top">
        {formatKrw(tx.impliedEV)}
      </td>

      {/* 5. 이론 주가 — 단일 시점 거래라 EV→주가 환산 안 함 */}
      <td className="px-3 py-3 text-right text-text-secondary align-top">—</td>

      {/* 6. 현재 주가 — 거래는 EV 기준 비교 */}
      <td className="px-3 py-3 text-right text-text-secondary align-top">—</td>

      {/* 7. 갭(%) — evGap(decimal) → percent */}
      <td
        className={`px-3 py-3 text-right font-mono tabular-nums align-top ${gapColorClass(tx.evGap)}`}
      >
        {formatGapPct(tx.evGap)}
      </td>

      {/* 8. 평가 라벨 (EV 기준) */}
      <td
        className={`px-4 py-3 text-sm align-top ${labelClass(tx.evLabel)}`}
      >
        {LABEL_TO_KO[tx.evLabel]}
      </td>
    </tr>
  );
}
