"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { listGroupsSorted } from "@/lib/storage/peer-groups";
import type { PeerGroup } from "@/types/peer-group";

interface Props {
  activeGroupId: string | null;
  onGroupChange: (groupId: string | null) => void;
}

export function WatchlistGroupSelector({
  activeGroupId,
  onGroupChange,
}: Props) {
  const [groups, setGroups] = useState<PeerGroup[]>([]);

  useEffect(() => {
    setGroups(listGroupsSorted());
  }, []);

  return (
    <div className="flex items-center gap-2 text-sm">
      <label
        htmlFor="watchlist-group-select"
        className="text-xs text-[var(--color-text-secondary)]"
      >
        그룹별 보기:
      </label>
      <select
        id="watchlist-group-select"
        value={activeGroupId ?? ""}
        onChange={(e) => onGroupChange(e.target.value === "" ? null : e.target.value)}
        className="px-2 py-1 text-sm rounded border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] outline-none focus:border-[var(--color-accent)]"
      >
        <option value="">전체 워치리스트</option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name} ({g.companyIds.length}개)
          </option>
        ))}
      </select>
      {activeGroupId !== null && (
        <button
          type="button"
          onClick={() => onGroupChange(null)}
          className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] transition-colors"
          aria-label="그룹 해제"
        >
          <X size={12} />
          그룹 해제
        </button>
      )}
    </div>
  );
}
