"use client";

import { useEffect, useState } from "react";
import type { ValueChain } from "@/types/classification";
import { getCompanyTags } from "@/lib/storage/tags";

interface Props {
  companyId: string;
  size?: "sm" | "xs";
}

export function ValueChainTagBadges({ companyId, size = "sm" }: Props) {
  const [tags, setTags] = useState<ValueChain[]>([]);

  useEffect(() => {
    const stored = getCompanyTags(companyId);
    setTags(stored?.valueChain ?? []);
  }, [companyId]);

  if (tags.length === 0) return null;

  const sizeClass =
    size === "xs"
      ? "px-1.5 py-0.5 text-[10px] rounded"
      : "px-2 py-0.5 text-xs rounded";

  return (
    <div className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <span
          key={tag}
          className={`${sizeClass} bg-[--color-surface] text-[--color-text-secondary] border border-[--color-border]`}
        >
          {tag}
        </span>
      ))}
    </div>
  );
}
