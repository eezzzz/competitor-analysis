"use client";

import type { ValueChain } from "@/types/classification";

const VALUE_CHAIN_OPTIONS: ValueChain[] = [
  "Upstream",
  "Midstream",
  "Downstream",
  "Trading",
  "Services",
];

export interface ValueChainFilterCounts {
  Upstream: number;
  Midstream: number;
  Downstream: number;
  Trading: number;
  Services: number;
}

interface Props {
  selected: ValueChain[];
  onChange: (selected: ValueChain[]) => void;
  showUntagged: boolean;
  onToggleUntagged: () => void;
  counts: ValueChainFilterCounts;
  untaggedCount: number;
}

const CHIP_BASE =
  "px-3 py-1.5 text-sm rounded-md transition-colors cursor-pointer";
const CHIP_ACTIVE =
  "bg-[var(--color-ink)] text-white border border-transparent";
const CHIP_INACTIVE =
  "border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]";

export function ValueChainFilter({
  selected,
  onChange,
  showUntagged,
  onToggleUntagged,
  counts,
  untaggedCount,
}: Props) {
  const allActive = selected.length === 0 && !showUntagged;

  const toggle = (vc: ValueChain) => {
    if (selected.includes(vc)) {
      onChange(selected.filter((x) => x !== vc));
    } else {
      onChange([...selected, vc]);
    }
  };

  const resetAll = () => {
    onChange([]);
    if (showUntagged) onToggleUntagged();
  };

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={resetAll}
        aria-pressed={allActive}
        className={`${CHIP_BASE} ${allActive ? CHIP_ACTIVE : CHIP_INACTIVE}`}
      >
        전체
      </button>
      {VALUE_CHAIN_OPTIONS.map((vc) => {
        const active = selected.includes(vc);
        return (
          <button
            key={vc}
            type="button"
            onClick={() => toggle(vc)}
            aria-pressed={active}
            className={`${CHIP_BASE} ${active ? CHIP_ACTIVE : CHIP_INACTIVE}`}
          >
            {vc} <span className="opacity-70 ml-0.5">({counts[vc]})</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onToggleUntagged}
        aria-pressed={showUntagged}
        className={`${CHIP_BASE} ${showUntagged ? CHIP_ACTIVE : CHIP_INACTIVE}`}
      >
        미분류 <span className="opacity-70 ml-0.5">({untaggedCount})</span>
      </button>
    </div>
  );
}
