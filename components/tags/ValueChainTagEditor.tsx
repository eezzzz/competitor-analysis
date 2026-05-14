"use client";

import { useEffect, useState } from "react";
import type { ValueChain } from "@/types/classification";
import { getCompanyTags, setCompanyTags } from "@/lib/storage/tags";

const VALUE_CHAIN_OPTIONS: ValueChain[] = [
  "Upstream",
  "Midstream",
  "Downstream",
  "Trading",
  "Services",
];

interface Props {
  companyId: string;
  onChange?: (tags: ValueChain[]) => void;
}

export function ValueChainTagEditor({ companyId, onChange }: Props) {
  const [selected, setSelected] = useState<ValueChain[]>([]);

  useEffect(() => {
    const stored = getCompanyTags(companyId);
    setSelected(stored?.valueChain ?? []);
  }, [companyId]);

  const toggle = (tag: ValueChain) => {
    setSelected((prev) => {
      const next = prev.includes(tag)
        ? prev.filter((t) => t !== tag)
        : [...prev, tag];
      setCompanyTags(companyId, next, "manual");
      onChange?.(next);
      return next;
    });
  };

  return (
    <div className="flex flex-wrap gap-2">
      {VALUE_CHAIN_OPTIONS.map((tag) => {
        const active = selected.includes(tag);
        return (
          <button
            key={tag}
            type="button"
            onClick={() => toggle(tag)}
            aria-pressed={active}
            className={
              active
                ? "px-3 py-1.5 text-sm rounded-md transition-colors cursor-pointer bg-[var(--color-ink)] text-white border border-transparent"
                : "px-3 py-1.5 text-sm rounded-md transition-colors cursor-pointer border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]"
            }
          >
            {tag}
          </button>
        );
      })}
    </div>
  );
}
