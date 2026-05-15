"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, Download, RotateCw, Search, Star, X } from "lucide-react";
import { useWatchlist } from "@/lib/storage/watchlist";
import { useSelfCompany } from "@/contexts/CompanyContext";
import type { ValuationResponse } from "@/lib/types/valuation-api";
import { formatCurrency } from "@/lib/formatters";
import { exportPeerComparison } from "@/lib/export/excel-export";
import {
  fetchValuationCached,
  getCachedValuation,
  getCompanyError,
  getCompanyFetchState,
  refetchValuation,
  subscribeFetchStore,
  type CompanyFetchState,
} from "@/lib/valuation/client-fetch";
import { LoadingDots } from "@/components/ui/LoadingDots";
import { Skeleton } from "@/components/ui/Skeleton";
import { ValueChainTagBadges } from "@/components/tags/ValueChainTagBadges";
import {
  ValueChainFilter,
  type ValueChainFilterCounts,
} from "@/components/watchlist/ValueChainFilter";
import { WatchlistGroupSelector } from "@/components/peer-groups/WatchlistGroupSelector";
import { getGroup } from "@/lib/storage/peer-groups";
import {
  getActiveGroupId,
  setActiveGroupId,
} from "@/lib/storage/watchlist-active-group";
import type { WatchlistItem } from "@/lib/storage/watchlist";
import type { ValueChain } from "@/types/classification";
import {
  getWatchlistFilter,
  setWatchlistFilter,
} from "@/lib/storage/watchlist-filter";
import { getCompanyTags } from "@/lib/storage/tags";

const MAX_PEER_COMPARE = 10;

export default function WatchlistPage() {
  const router = useRouter();
  const { items, isHydrated, add, remove, isInWatchlist } = useWatchlist();
  const { selfCompany } = useSelfCompany();
  const [, force] = useState(0);

  // V/C 필터 상태
  const [selectedVC, setSelectedVC] = useState<ValueChain[]>([]);
  const [showUntagged, setShowUntagged] = useState(false);

  // 그룹 모드 상태 (null = 전체 워치리스트)
  const [activeGroupId, setActiveGroupIdState] = useState<string | null>(null);

  useEffect(() => {
    setSelectedVC(getWatchlistFilter());
    setActiveGroupIdState(getActiveGroupId());
  }, []);

  const handleGroupChange = (groupId: string | null) => {
    setActiveGroupIdState(groupId);
    setActiveGroupId(groupId);
  };

  // 활성 그룹 객체 (없거나 삭제됐으면 null)
  const activeGroup = activeGroupId ? getGroup(activeGroupId) : null;
  // 활성 그룹 ID가 set돼있는데 그룹이 사라졌다면 자동 해제 (백업 import 후 등)
  useEffect(() => {
    if (activeGroupId && !activeGroup) {
      setActiveGroupId(null);
      setActiveGroupIdState(null);
    }
  }, [activeGroupId, activeGroup]);

  const handleVCChange = (vc: ValueChain[]) => {
    setSelectedVC(vc);
    setWatchlistFilter(vc);
  };

  const handleToggleUntagged = () => {
    setShowUntagged((prev) => !prev);
  };

  const resetFilters = () => {
    setSelectedVC([]);
    setWatchlistFilter([]);
    setShowUntagged(false);
  };

  // store 변경 구독 — 큐의 상태가 바뀌면 다시 그림
  useEffect(() => subscribeFetchStore(() => force((n) => n + 1)), []);

  // 그룹 모드: 그룹 멤버 ID들 (그룹 없으면 빈 배열)
  const groupCompanyIds = activeGroup?.companyIds ?? [];

  // 표시 source — 그룹 모드면 그룹 멤버, 아니면 워치리스트.
  // 그룹 멤버 중 워치리스트에 있으면 진짜 WatchlistItem, 없으면 stub.
  const itemsByCompanyId = new Map(items.map((it) => [it.companyId, it]));
  const sourceItems: WatchlistItem[] =
    activeGroup === null
      ? items
      : groupCompanyIds.map((id) => {
          const existing = itemsByCompanyId.get(id);
          if (existing) return existing;
          // stub: 캐시된 valuation에서 회사명 우선 추출, 없으면 ID로 fallback
          const cached = getCachedValuation(id);
          return {
            companyId: id,
            companyName: cached?.company.name ?? id,
            ticker: cached?.company.ticker,
            country: cached?.company.country ?? "KR",
            addedAt: new Date().toISOString(),
          };
        });

  // 표시 대상 회사들 모두 큐에 enqueue (캐시 hit는 즉시 resolve)
  useEffect(() => {
    if (!isHydrated) return;
    for (const it of sourceItems) {
      fetchValuationCached(it.companyId).catch(() => {
        /* error는 store에 기록됨 */
      });
    }
    // sourceItems는 매 렌더 재계산되지만 회사 ID 목록이 변할 때만 의미 있음.
    // 의존성 단순화: items + groupCompanyIds 변할 때만 트리거.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, isHydrated, activeGroupId]);

  const handlePeerCompare = () => {
    if (items.length === 0) return;
    router.push(`/peer-comparison?fromWatchlist=true`);
  };

  // store 변경 시 force가 트리거하므로 매 렌더마다 재계산
  // 그룹 모드면 그룹 회사 기준, 아니면 워치리스트 기준
  const loadedEntries = sourceItems
    .map((it) => getCachedValuation(it.companyId))
    .filter((x): x is ValuationResponse => x !== undefined);

  const handleExport = () => {
    if (loadedEntries.length === 0) return;
    const valuations = new Map<string, ValuationResponse>();
    for (const v of loadedEntries) valuations.set(v.company.id, v);
    exportPeerComparison({
      companies: loadedEntries.map((v) => v.company),
      valuations,
      selfCompanyId: selfCompany?.id ?? null,
    });
  };

  if (!isHydrated) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-10 text-text-secondary">
        로딩 중...
      </div>
    );
  }

  // 빈 상태: 워치리스트도 비어있고 활성 그룹도 없을 때만 안내
  if (items.length === 0 && activeGroup === null) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-10">
        <h1 className="text-2xl font-bold mb-1 flex items-center gap-2">
          <Star size={22} className="text-accent" fill="currentColor" />
          워치리스트
        </h1>
        <p className="text-sm text-text-secondary mb-4">등록된 회사 0개</p>
        <div className="mb-6">
          <WatchlistGroupSelector
            activeGroupId={activeGroupId}
            onGroupChange={handleGroupChange}
          />
        </div>
        <div className="rounded-lg border border-border bg-surface p-10 text-center">
          <p className="text-text-secondary mb-4">
            아직 추가된 회사가 없습니다.
            <br />
            회사 검색에서 ⭐ 별표를 눌러 추가하세요.
          </p>
          <Link
            href="/search"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-bold bg-accent text-canvas hover:bg-accent-hover transition-colors"
          >
            <Search size={14} />
            회사 검색으로 이동
          </Link>
        </div>
      </div>
    );
  }

  const exportDisabled = loadedEntries.length === 0;
  const peerOverLimit = sourceItems.length > MAX_PEER_COMPARE;

  // V/C 카운트 + 미분류 카운트 (sourceItems 기준 — 그룹 모드면 그룹 회사들)
  const { counts, untaggedCount } = (() => {
    const c: ValueChainFilterCounts = {
      Upstream: 0,
      Midstream: 0,
      Downstream: 0,
      Trading: 0,
      Services: 0,
    };
    let untagged = 0;
    for (const it of sourceItems) {
      const vcList = getCompanyTags(it.companyId)?.valueChain ?? [];
      if (vcList.length === 0) {
        untagged++;
      } else {
        for (const vc of vcList) c[vc]++;
      }
    }
    return { counts: c, untaggedCount: untagged };
  })();

  // 그룹 모드 + V/C 필터 = AND (sourceItems에 V/C 필터 적용)
  const filteredItems = sourceItems.filter((it) => {
    const vcList = getCompanyTags(it.companyId)?.valueChain ?? [];
    if (selectedVC.length === 0 && !showUntagged) return true;
    if (showUntagged && vcList.length === 0) return true;
    if (selectedVC.some((vc) => vcList.includes(vc))) return true;
    return false;
  });

  const filterActive = selectedVC.length > 0 || showUntagged;

  return (
    <div className="max-w-4xl mx-auto px-6 py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-bold mb-1 flex items-center gap-2">
          <Star size={22} className="text-accent" fill="currentColor" />
          워치리스트
        </h1>
        <p className="text-sm text-text-secondary">
          등록된 회사 {items.length}개
          {peerOverLimit && (
            <span className="ml-2 text-text-secondary">
              (Peer 비교는 최대 {MAX_PEER_COMPARE}개)
            </span>
          )}
        </p>
      </header>

      <div className="mb-6">
        <WatchlistGroupSelector
          activeGroupId={activeGroupId}
          onGroupChange={handleGroupChange}
        />
      </div>

      {activeGroup !== null && (
        <div className="mb-6 px-4 py-3 rounded-md bg-[var(--color-surface)] border border-[var(--color-accent)] text-sm text-[var(--color-text-primary)] flex items-center justify-between gap-3">
          <div>
            <span className="font-bold">[{activeGroup.name}]</span> 보는 중 ·{" "}
            {sourceItems.length}개 회사
            <span className="text-[var(--color-text-secondary)] ml-1">
              (워치리스트에 없는 회사 포함)
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleGroupChange(null)}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-canvas)] transition-colors shrink-0"
          >
            <X size={12} />
            그룹 해제
          </button>
        </div>
      )}

      <div className="mb-6">
        <ValueChainFilter
          selected={selectedVC}
          onChange={handleVCChange}
          showUntagged={showUntagged}
          onToggleUntagged={handleToggleUntagged}
          counts={counts}
          untaggedCount={untaggedCount}
        />
      </div>

      <div className="flex items-center gap-2 mb-6">
        <button
          type="button"
          onClick={handlePeerCompare}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-bold bg-accent text-canvas hover:bg-accent-hover transition-colors"
        >
          <BarChart3 size={14} />
          모두 Peer 비교
        </button>
        <button
          type="button"
          disabled={exportDisabled}
          onClick={handleExport}
          title={
            exportDisabled
              ? "데이터 로딩 완료 후 다시 시도하세요"
              : "Excel 파일로 내보내기"
          }
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-bold transition-colors ${
            exportDisabled
              ? "bg-surface border border-border text-text-secondary cursor-not-allowed"
              : "bg-surface border border-border text-text-primary hover:bg-canvas"
          }`}
        >
          <Download size={14} />
          Excel 내보내기
        </button>
      </div>

      {filteredItems.length === 0 && filterActive ? (
        <div className="rounded-lg border border-border bg-surface p-8 text-center">
          <p className="text-text-secondary mb-4">
            선택한 분류에 해당하는 회사가 없습니다.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center px-3 py-2 rounded-md text-sm font-bold border border-[var(--color-border)] text-text-primary hover:bg-canvas transition-colors"
          >
            필터 초기화
          </button>
        </div>
      ) : (
        <ul className="space-y-2">
          {filteredItems.map((it) => {
            const isSelf = selfCompany?.id === it.companyId;
            const data = getCachedValuation(it.companyId);
            const state = getCompanyFetchState(it.companyId);
            const error = getCompanyError(it.companyId);
            const inWatchlist = isInWatchlist(it.companyId);

            // 그룹 모드 별표 토글: 캐시된 Company 정보가 있어야 add 가능
            const handleToggleWatchlist = () => {
              if (inWatchlist) {
                remove(it.companyId);
              } else if (data?.company) {
                add(data.company);
              }
            };
            // 별표 활성화 조건: 그룹 모드 + (이미 워치리스트 or 캐시된 Company 존재)
            const canToggle =
              activeGroup !== null &&
              (inWatchlist || data?.company !== undefined);

            return (
              <li key={it.companyId}>
                <WatchlistCard
                  item={it}
                  isSelf={isSelf}
                  data={data}
                  state={state}
                  error={error}
                  onOpen={() => router.push(`/company/${it.companyId}`)}
                  onRemove={() => remove(it.companyId)}
                  onRetry={() => refetchValuation(it.companyId).catch(() => {})}
                  groupMode={activeGroup !== null}
                  inWatchlist={inWatchlist}
                  canToggleWatchlist={canToggle}
                  onToggleWatchlist={handleToggleWatchlist}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function WatchlistCard({
  item,
  isSelf,
  data,
  state,
  error,
  onOpen,
  onRemove,
  onRetry,
  groupMode,
  inWatchlist,
  canToggleWatchlist,
  onToggleWatchlist,
}: {
  item: ReturnType<typeof useWatchlist>["items"][number];
  isSelf: boolean;
  data: ValuationResponse | undefined;
  state: CompanyFetchState | undefined;
  error: string | undefined;
  onOpen: () => void;
  onRemove: () => void;
  onRetry: () => void;
  groupMode: boolean;
  inWatchlist: boolean;
  canToggleWatchlist: boolean;
  onToggleWatchlist: () => void;
}) {
  const isQueued = state === "queued";
  const isRunning = state === "running";
  const isErrored = state === "error";

  return (
    <div
      onClick={onOpen}
      className={`group flex items-center gap-5 px-5 py-4 rounded-lg border transition-colors cursor-pointer ${
        isSelf
          ? "bg-positive/10 border-positive/40 hover:border-accent"
          : isErrored
            ? "bg-surface border-negative/40 hover:border-negative"
            : "bg-surface border-border hover:bg-canvas hover:border-accent"
      }`}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <div className="text-base font-bold truncate">{item.companyName}</div>
          <ValueChainTagBadges companyId={item.companyId} size="sm" />
          {isSelf && (
            <span className="text-xs text-accent font-bold shrink-0">
              ⭐ 자사
            </span>
          )}
          {data?.company.isListed === false && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-border text-text-secondary shrink-0">
              비상장
            </span>
          )}
          {isRunning && <LoadingDots size={14} />}
          {isQueued && (
            <span className="text-[11px] text-text-secondary">대기 중</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-text-secondary">
          {data?.company.nameEn && <span>{data.company.nameEn}</span>}
          {item.ticker && (
            <>
              <span className="text-border">|</span>
              <span className="font-mono">{item.ticker}</span>
            </>
          )}
          <span className="text-border">|</span>
          <span>추가일 {item.addedAt.slice(0, 10)}</span>
        </div>

        {isErrored ? (
          <div className="mt-2 flex items-center gap-3">
            <span className="text-sm text-negative" title={error}>
              ⚠ 데이터 로드 실패
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRetry();
              }}
              className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
            >
              <RotateCw size={11} />
              재시도
            </button>
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <MetricChip
              label="시총"
              loading={!data}
              muted={isQueued}
              value={
                data
                  ? formatCurrency(data.snapshot.marketCap, data.snapshot.currency)
                  : "—"
              }
            />
            <MetricChip
              label="PER"
              loading={!data}
              muted={isQueued}
              value={
                data?.multiples.current.per != null
                  ? `${data.multiples.current.per.toFixed(2)}x`
                  : "—"
              }
            />
            <MetricChip
              label="PBR"
              loading={!data}
              muted={isQueued}
              value={
                data?.multiples.current.pbr != null
                  ? `${data.multiples.current.pbr.toFixed(2)}x`
                  : "—"
              }
            />
            <MetricChip
              label="EV/EBITDA"
              loading={!data}
              muted={isQueued}
              value={
                data?.multiples.current.evToEbitda != null
                  ? `${data.multiples.current.evToEbitda.toFixed(2)}x`
                  : "—"
              }
            />
          </div>
        )}
      </div>
      {groupMode ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (canToggleWatchlist) onToggleWatchlist();
          }}
          disabled={!canToggleWatchlist}
          aria-label={
            inWatchlist ? "워치리스트에서 제거" : "워치리스트에 추가"
          }
          title={
            !canToggleWatchlist
              ? "회사 정보 로딩 중..."
              : inWatchlist
                ? "워치리스트에서 제거"
                : "워치리스트에 추가"
          }
          aria-pressed={inWatchlist}
          className="shrink-0 p-2 rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Star
            size={18}
            className={
              inWatchlist
                ? "text-[var(--color-accent)]"
                : "text-[var(--color-text-secondary)]"
            }
            fill={inWatchlist ? "currentColor" : "none"}
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label="워치리스트에서 제거"
          title="워치리스트에서 제거"
          className="shrink-0 p-2 rounded-md text-text-secondary hover:text-negative hover:bg-canvas transition-colors"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}

function MetricChip({
  label,
  value,
  loading,
  muted,
}: {
  label: string;
  value: string;
  loading: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="text-xs text-text-secondary">{label}</span>
      {loading ? (
        <Skeleton className="h-3 w-14" muted={muted} />
      ) : (
        <span className="font-mono tabular-nums text-text-primary">{value}</span>
      )}
    </div>
  );
}
