"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Star, TrendingUp, X, Download } from "lucide-react";
import { useSelfCompany } from "@/contexts/CompanyContext";
import { useWatchlist } from "@/lib/storage/watchlist";
import type { Company } from "@/lib/data-sources/types";
import { CompanySearchModal } from "@/components/peer/CompanySearchModal";
import {
  ComparisonTable,
  type CompanyEntry,
} from "@/components/peer/ComparisonTable";
import { MultipleTrendChart } from "@/components/peer/MultipleTrendChart";
import { MultiplesTable } from "@/components/peer/MultiplesTable";
import { exportPeerComparison } from "@/lib/export/excel-export";
import type {
  MultipleKey,
  ValuationResponse,
} from "@/lib/types/valuation-api";
import { colorForIndex } from "@/lib/peer-colors";
import { formatDateTime } from "@/lib/formatters";
import {
  fetchValuationCached,
  getCachedValuation,
  getCompanyError,
  getCompanyFetchState,
  refetchValuation,
  subscribeFetchStore,
} from "@/lib/valuation/client-fetch";
import { LoadingDots } from "@/components/ui/LoadingDots";
import { GroupManagerDropdown } from "@/components/peer-groups/GroupManagerDropdown";

const MAX_COMPANIES = 10;

export default function PeerComparisonPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-text-secondary">로딩 중...</div>
      }
    >
      <PeerComparisonInner />
    </Suspense>
  );
}

function PeerComparisonInner() {
  const router = useRouter();
  const search = useSearchParams();
  const { selfCompany, isHydrated } = useSelfCompany();
  const { items: watchlistItems, isHydrated: watchlistHydrated } =
    useWatchlist();
  const initialCompany = search.get("initialCompany");
  const fromWatchlist = search.get("fromWatchlist") === "true";
  const [overLimitWarning, setOverLimitWarning] = useState<string | null>(null);

  // 회사 ID 순서 유지
  const [order, setOrder] = useState<string[]>([]);
  // ID → 기본 메타(검색 시 받은 Company 객체 또는 스텁). cached valuation의 company가 우선.
  const [stubs, setStubs] = useState<Map<string, Company>>(new Map());
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<MultipleKey>("evToEbitda");
  // 자동 초기 추가가 한 번만 일어나도록
  const initializedRef = useRef(false);

  // store 변경 구독 (한 번 — entries는 store에서 직접 조회)
  const [, force] = useState(0);
  useEffect(() => subscribeFetchStore(() => force((n) => n + 1)), []);

  const addCompany = useCallback((company: Company) => {
    setOrder((prev) => {
      if (prev.includes(company.id)) return prev;
      if (prev.length >= MAX_COMPANIES) return prev;
      return [...prev, company.id];
    });
    setStubs((prev) => {
      const next = new Map(prev);
      if (!next.has(company.id)) next.set(company.id, company);
      return next;
    });
    // 캐시/큐로 위임 (이미 캐시 hit면 즉시 resolve)
    fetchValuationCached(company.id).catch(() => {
      /* error는 store에 기록됨 */
    });
  }, []);

  const addCompanyById = useCallback((id: string) => {
    setOrder((prev) => {
      if (prev.includes(id)) return prev;
      if (prev.length >= MAX_COMPANIES) return prev;
      return [...prev, id];
    });
    setStubs((prev) => {
      if (prev.has(id)) return prev;
      const next = new Map(prev);
      next.set(id, {
        id,
        name: id,
        country: id.split("-")[0] ?? "KR",
        currency: "KRW",
        isListed: true,
        dataSource: "DART",
      });
      return next;
    });
    fetchValuationCached(id).catch(() => {});
  }, []);

  const removeCompany = useCallback((id: string) => {
    setOrder((prev) => prev.filter((x) => x !== id));
    setStubs((prev) => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  }, []);

  // 그룹 불러오기 — 현재 선택 완전 교체. MAX_COMPANIES 초과 시 앞에서부터 자름.
  const loadGroupCompanies = useCallback(
    (companyIds: string[]) => {
      const trimmed = companyIds.slice(0, MAX_COMPANIES);
      setOrder([]);
      setStubs(new Map());
      // 비동기 fetch 시작 — addCompanyById가 stub + fetchValuationCached 처리
      for (const id of trimmed) {
        addCompanyById(id);
      }
    },
    [addCompanyById],
  );

  const retryCompany = useCallback((id: string) => {
    refetchValuation(id).catch(() => {});
  }, []);

  // 초기 자동 추가: 자사 + initialCompany 쿼리 + fromWatchlist
  useEffect(() => {
    if (!isHydrated) return;
    if (fromWatchlist && !watchlistHydrated) return; // 워치리스트 사용 시 hydration 대기
    if (initializedRef.current) return;
    initializedRef.current = true;

    const seen = new Set<string>();
    const add = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      if (id === selfCompany?.id) addCompany(selfCompany);
      else addCompanyById(id);
    };

    // 자사 자동 추가 (워치리스트 모드든 일반 모드든 자사 우선)
    if (selfCompany) add(selfCompany.id);

    if (fromWatchlist) {
      const beforeCount = seen.size;
      for (const it of watchlistItems) {
        if (seen.size >= MAX_COMPANIES) break;
        add(it.companyId);
      }
      const total = beforeCount + watchlistItems.length;
      if (total > MAX_COMPANIES) {
        setOverLimitWarning(
          `워치리스트 ${watchlistItems.length}개 중 ${MAX_COMPANIES - beforeCount}개만 추가됨 (최대 ${MAX_COMPANIES}개)`,
        );
      }
    } else if (initialCompany) {
      add(initialCompany);
    }
  }, [
    isHydrated,
    watchlistHydrated,
    fromWatchlist,
    selfCompany,
    initialCompany,
    watchlistItems,
    addCompany,
    addCompanyById,
  ]);

  // 화면용 entries — store에서 동적으로 구성 (force 리렌더 시 매번 재계산)
  const orderedEntries: CompanyEntry[] = order.map((id) => {
    const cached = getCachedValuation(id);
    const fetchState = getCompanyFetchState(id);
    const baseCompany = cached?.company ?? stubs.get(id) ?? {
      id,
      name: id,
      country: id.split("-")[0] ?? "KR",
      currency: "KRW",
      isListed: true,
      dataSource: "DART",
    };
    if (cached) {
      return { company: baseCompany, state: "loaded", data: cached };
    }
    if (fetchState === "error") {
      return {
        company: baseCompany,
        state: "error",
        error: getCompanyError(id),
      };
    }
    return {
      company: baseCompany,
      state: fetchState === "running" ? "loading" : "queued",
    };
  });

  const addedIds = useMemo(() => new Set(order), [order]);
  const atLimit = order.length >= MAX_COMPANIES;

  // 모든 loaded 회사 중 snapshot.fetchedAt 최신값
  const lastUpdated = useMemo(() => {
    let max = "";
    for (const e of orderedEntries) {
      const t = e.data?.snapshot.fetchedAt;
      if (t && t > max) max = t;
    }
    return max;
  }, [orderedEntries]);

  const loadedEntries = orderedEntries.filter(
    (e) => e.state === "loaded" && e.data,
  );
  const canExport = loadedEntries.length >= 1;

  const handleExport = () => {
    const valuations = new Map<string, ValuationResponse>();
    for (const e of loadedEntries) {
      if (e.data) valuations.set(e.company.id, e.data);
    }
    exportPeerComparison({
      companies: loadedEntries.map((e) => e.company),
      valuations,
      selfCompanyId: selfCompany?.id ?? null,
    });
  };

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold mb-1">Peer 비교 분석</h1>
        <div className="text-sm text-text-secondary flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            자사:{" "}
            <span className="text-text-primary font-bold">
              {selfCompany?.name ?? "(미등록)"}
            </span>
          </span>
          {lastUpdated && (
            <span>마지막 업데이트: {formatDateTime(lastUpdated)}</span>
          )}
        </div>
      </header>

      <section className="mb-6 rounded-lg border border-border bg-surface p-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={atLimit}
              onClick={() => setSearchModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-bold transition-colors ${
                atLimit
                  ? "bg-border text-text-secondary cursor-not-allowed"
                  : "bg-accent text-canvas hover:bg-accent-hover"
              }`}
            >
              <Plus size={14} />
              회사 추가
            </button>
            <button
              type="button"
              disabled={atLimit || watchlistItems.length === 0}
              onClick={() => {
                let addedCount = 0;
                let skippedOverLimit = 0;
                for (const it of watchlistItems) {
                  if (order.length + addedCount >= MAX_COMPANIES) {
                    skippedOverLimit++;
                    continue;
                  }
                  if (order.includes(it.companyId)) continue;
                  addCompanyById(it.companyId);
                  addedCount++;
                }
                if (skippedOverLimit > 0) {
                  setOverLimitWarning(
                    `${addedCount}개 추가됨, ${skippedOverLimit}개는 한도(${MAX_COMPANIES})로 인해 건너뜀`,
                  );
                } else if (addedCount === 0) {
                  setOverLimitWarning("이미 모두 추가됨");
                  setTimeout(() => setOverLimitWarning(null), 3000);
                }
              }}
              title={
                watchlistItems.length === 0
                  ? "워치리스트가 비어있습니다"
                  : "워치리스트의 모든 회사를 비교 대상에 추가"
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-bold transition-colors ${
                atLimit || watchlistItems.length === 0
                  ? "bg-surface border border-border text-text-secondary cursor-not-allowed"
                  : "bg-surface border border-border text-text-primary hover:bg-canvas"
              }`}
            >
              <Star size={14} />
              워치리스트 모두 추가
            </button>
            <button
              type="button"
              disabled={order.length < 2}
              onClick={() => {
                // 자사가 selectedCompanies에 있으면 자사를 target으로, 아니면 첫 회사
                const targetId =
                  selfCompany && order.includes(selfCompany.id)
                    ? selfCompany.id
                    : order[0];
                const peerIds = order.filter((id) => id !== targetId);
                const url = `/valuation?target=${encodeURIComponent(targetId)}&peers=${peerIds
                  .map((p) => encodeURIComponent(p))
                  .join(",")}`;
                router.push(url);
              }}
              title={
                order.length < 2
                  ? "최소 2개 회사가 필요합니다 (target + peer 1개 이상)"
                  : "현재 그룹으로 상대가치평가 페이지로 이동"
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-bold transition-colors ${
                order.length < 2
                  ? "bg-surface border border-border text-text-secondary cursor-not-allowed"
                  : "bg-surface border border-border text-text-primary hover:bg-canvas"
              }`}
            >
              <TrendingUp size={14} />
              이 그룹으로 상대가치평가
            </button>
            <GroupManagerDropdown
              selectedCompanyIds={order}
              onLoadGroup={loadGroupCompanies}
            />
          </div>
          <span className="text-xs text-text-secondary">
            {order.length} / {MAX_COMPANIES}
            {atLimit && " (최대)"}
          </span>
        </div>

        {overLimitWarning && (
          <div className="mb-3 px-3 py-2 rounded-md bg-canvas border border-border text-xs text-text-secondary flex items-center justify-between">
            <span>{overLimitWarning}</span>
            <button
              type="button"
              onClick={() => setOverLimitWarning(null)}
              className="text-text-secondary hover:text-text-primary"
              aria-label="알림 닫기"
            >
              <X size={12} />
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {orderedEntries.length === 0 && (
            <span className="text-sm text-text-secondary">
              비교할 회사를 추가하세요
            </span>
          )}
          {orderedEntries.map((e, i) => {
            const isSelf = e.company.id === selfCompany?.id;
            const color = colorForIndex(i);
            const chipBorder =
              e.state === "queued"
                ? "border-dashed border-text-secondary/40"
                : e.state === "error"
                  ? "border-negative/50"
                  : "border-border";
            return (
              <span
                key={e.company.id}
                className={`inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-md bg-canvas border text-sm ${chipBorder}`}
              >
                <span
                  className="inline-block w-2 h-2 rounded-sm shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span>
                  {e.company.name}
                  {isSelf && " ⭐"}
                </span>
                {e.state === "loading" && <LoadingDots size={12} />}
                {e.state === "queued" && (
                  <span
                    className="text-[10px] text-text-secondary"
                    title="대기 중 (큐에서 차례를 기다리는 중)"
                  >
                    대기 중
                  </span>
                )}
                {e.state === "error" && (
                  <button
                    type="button"
                    onClick={() => retryCompany(e.company.id)}
                    title={`${e.error ?? "에러"} — 클릭해서 재시도`}
                    className="text-xs text-negative hover:underline px-1"
                  >
                    ⚠ 재시도
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeCompany(e.company.id)}
                  aria-label={`${e.company.name} 제거`}
                  className="ml-1 p-0.5 rounded hover:bg-border"
                >
                  <X size={12} className="text-text-secondary" />
                </button>
              </span>
            );
          })}
        </div>
      </section>

      <section className="mb-6">
        <h2 className="text-sm font-bold uppercase tracking-wider text-text-secondary mb-3">
          비교표
        </h2>
        <ComparisonTable
          entries={orderedEntries}
          selfCompanyId={selfCompany?.id ?? null}
        />
      </section>

      <section className="mb-6">
        <h2 className="text-sm font-bold uppercase tracking-wider text-text-secondary mb-3">
          상대가치 시계열
        </h2>
        <MultipleTrendChart
          entries={orderedEntries}
          selfCompanyId={selfCompany?.id ?? null}
          activeTab={activeTab}
          onTabChange={setActiveTab}
        />
      </section>

      <section className="mb-6">
        <h2 className="text-sm font-bold uppercase tracking-wider text-text-secondary mb-3">
          Multiples 비교 (5년 시계열)
        </h2>
        <MultiplesTable
          entries={orderedEntries}
          selfCompanyId={selfCompany?.id ?? null}
        />
      </section>

      <section className="flex justify-end">
        <button
          type="button"
          disabled={!canExport}
          onClick={handleExport}
          title={
            canExport ? "Excel 파일로 내보내기" : "비교할 회사를 1개 이상 추가하세요"
          }
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-bold transition-colors ${
            canExport
              ? "bg-surface border border-border hover:bg-canvas text-text-primary"
              : "bg-surface border border-border text-text-secondary cursor-not-allowed"
          }`}
        >
          <Download size={14} />
          Excel 내보내기
        </button>
      </section>

      <CompanySearchModal
        open={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        onSelect={(c) => {
          addCompany(c);
          setSearchModalOpen(false);
        }}
        alreadyAddedIds={addedIds}
      />
    </div>
  );
}
