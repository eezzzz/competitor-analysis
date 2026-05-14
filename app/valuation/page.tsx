"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import { Download, Edit3, Play, Plus, X } from "lucide-react";
import { useSelfCompany } from "@/contexts/CompanyContext";
import type { Company } from "@/lib/data-sources/types";
import { CompanySearchModal } from "@/components/peer/CompanySearchModal";
import { LoadingDots } from "@/components/ui/LoadingDots";
import { formatCurrency, formatDateTime } from "@/lib/formatters";
import {
  type AggregateMethod,
  type RelativeValuationOutput,
  type ValuationLabel,
} from "@/lib/valuation/relative-valuation";
import { exportRelativeValuation } from "@/lib/export/valuation-export";
import { ValueChainTagBadges } from "@/components/tags/ValueChainTagBadges";
import { LabelLegend } from "@/components/valuation/LabelLegend";
import { TransactionValuationRow } from "@/components/valuation/TransactionValuationRow";
import { TransactionDisclaimer } from "@/components/valuation/TransactionDisclaimer";
import { getTransactionValuations } from "@/lib/valuation/transaction-client";
import type { TransactionValuationResult } from "@/lib/valuation/transaction-valuation";
import {
  fetchValuationCached,
  getCachedValuation,
} from "@/lib/valuation/client-fetch";
import type { ValuationResponse } from "@/lib/types/valuation-api";

const METHOD_OPTIONS: Array<{ key: AggregateMethod; label: string }> = [
  { key: "median", label: "중앙값" },
  { key: "mean", label: "평균" },
  { key: "trimmed_mean", label: "Trimmed Mean" },
];

const LABEL_TEXT: Record<ValuationLabel, string> = {
  very_undervalued: "🟢 매우 저평가",
  undervalued: "🟢 저평가",
  fair: "⚪ 적정",
  overvalued: "🔴 고평가",
  very_overvalued: "🔴 매우 고평가",
};

function labelClass(label: ValuationLabel): string {
  switch (label) {
    case "very_overvalued":
      return "text-negative font-bold";
    case "overvalued":
      return "text-negative";
    case "fair":
      return "text-text-secondary";
    case "undervalued":
      return "text-accent";
    case "very_undervalued":
      return "text-accent font-bold";
  }
}

function gapClass(gap: number): string {
  if (!Number.isFinite(gap)) return "text-text-secondary";
  if (gap >= 50) return "text-negative font-bold";
  if (gap >= 10) return "text-negative";
  if (gap > -10) return "text-text-secondary";
  if (gap > -50) return "text-accent";
  return "text-accent font-bold";
}

function formatMultiple(v: number): string {
  if (!Number.isFinite(v)) return "—";
  return `${v.toFixed(2)}x`;
}

function formatPrice(v: number, currency: string): string {
  if (!Number.isFinite(v)) return "—";
  // 주가는 원 단위 (조/억 변환 안 함)
  if (currency === "KRW") {
    return `${Math.round(v).toLocaleString("en-US")}원`;
  }
  return `${v.toFixed(2)} ${currency}`;
}

function formatGap(gap: number): string {
  if (!Number.isFinite(gap)) return "—";
  const sign = gap >= 0 ? "+" : "";
  return `${sign}${gap.toFixed(1)}%`;
}

export default function ValuationPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-text-secondary">로딩 중...</div>
      }
    >
      <ValuationInner />
    </Suspense>
  );
}

function ValuationInner() {
  const search = useSearchParams();
  const { selfCompany, isHydrated } = useSelfCompany();

  const initialTarget = search.get("target");
  const initialPeers = search.get("peers")?.split(",").filter(Boolean) ?? [];

  const [target, setTarget] = useState<Company | null>(null);
  const [peers, setPeers] = useState<Company[]>([]);
  const [peerEnabled, setPeerEnabled] = useState<Map<string, boolean>>(
    new Map(),
  );
  const [method, setMethod] = useState<AggregateMethod>("median");
  const [pickerMode, setPickerMode] = useState<"target" | "peer" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RelativeValuationOutput | null>(null);

  // 초기화 한 번만
  const initializedRef = useRef(false);
  // URL에서 받은 peers는 stub Company로 일단 채워두고, 평가 시 server에서 진짜 정보 받음
  const stubFromId = useCallback((id: string): Company => {
    return {
      id,
      name: id,
      country: id.split("-")[0] ?? "KR",
      currency: "KRW",
      isListed: true,
      dataSource: "DART",
    };
  }, []);

  useEffect(() => {
    if (!isHydrated || initializedRef.current) return;
    initializedRef.current = true;

    // 우선순위: URL target > selfCompany
    if (initialTarget) {
      setTarget(stubFromId(initialTarget));
    } else if (selfCompany) {
      setTarget(selfCompany);
    }

    // peers
    const peerStubs = initialPeers
      .filter((id) => id !== (initialTarget ?? selfCompany?.id))
      .map(stubFromId);
    if (peerStubs.length > 0) {
      setPeers(peerStubs);
      const m = new Map<string, boolean>();
      for (const p of peerStubs) m.set(p.id, true);
      setPeerEnabled(m);
    }
  }, [isHydrated, initialTarget, initialPeers, selfCompany, stubFromId]);

  const selectedPeerIds = useMemo(
    () =>
      peers
        .filter((p) => peerEnabled.get(p.id) !== false)
        .filter((p) => p.id !== target?.id)
        .map((p) => p.id),
    [peers, peerEnabled, target],
  );

  const runEvaluation = useCallback(async () => {
    if (!target || selectedPeerIds.length < 1) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/valuation/relative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetCompanyId: target.id,
          peerCompanyIds: selectedPeerIds,
          aggregateMethod: method,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      const output = data.output as RelativeValuationOutput;
      setResult(output);
      // 응답으로 받은 진짜 회사 정보로 stub 교체
      if (output.target) setTarget(output.target);
      if (output.peers.length > 0) {
        setPeers((prev) =>
          prev.map((p) => output.peers.find((np) => np.id === p.id) ?? p),
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [target, selectedPeerIds, method]);

  // URL에서 target+peers 들고 들어왔으면 자동 실행
  const autoRanRef = useRef(false);
  useEffect(() => {
    if (autoRanRef.current) return;
    if (!initialTarget) return;
    if (!target || selectedPeerIds.length < 1) return;
    autoRanRef.current = true;
    runEvaluation();
  }, [initialTarget, target, selectedPeerIds, runEvaluation]);

  const addPeer = (c: Company) => {
    if (target?.id === c.id) return;
    setPeers((prev) => {
      if (prev.some((p) => p.id === c.id)) return prev;
      return [...prev, c];
    });
    setPeerEnabled((prev) => {
      const next = new Map(prev);
      if (!next.has(c.id)) next.set(c.id, true);
      return next;
    });
    setResult(null);
  };

  const removePeer = (id: string) => {
    setPeers((prev) => prev.filter((p) => p.id !== id));
    setPeerEnabled((prev) => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
    setResult(null);
  };

  const togglePeer = (id: string) => {
    setPeerEnabled((prev) => {
      const next = new Map(prev);
      next.set(id, !(prev.get(id) ?? true));
      return next;
    });
  };

  const handleExport = () => {
    if (result) exportRelativeValuation(result);
  };

  const canRun = !!target && selectedPeerIds.length >= 1 && !loading;

  if (!isHydrated) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-10 text-text-secondary">
        로딩 중...
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-6 py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-bold mb-1">상대가치평가</h1>
        <div className="text-sm text-text-secondary">
          자사:{" "}
          <span className="text-text-primary font-bold">
            {selfCompany?.name ?? "(미등록)"}
          </span>
        </div>
      </header>

      <LabelLegend />

      {/* 설정 패널 */}
      <section className="mb-6 rounded-lg border border-border bg-surface p-5 space-y-5">
        {/* 대상 회사 */}
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-text-secondary mb-2">
            대상 회사
          </div>
          <button
            type="button"
            onClick={() => setPickerMode("target")}
            className="inline-flex items-center justify-between gap-2 min-w-[260px] px-3 py-2 rounded-md bg-canvas border border-border hover:border-accent transition-colors text-left"
          >
            <span className="font-bold">
              {target?.name ?? "대상 회사를 선택하세요"}
            </span>
            <Edit3 size={14} className="text-text-secondary" />
          </button>
        </div>

        {/* Peer 그룹 */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-bold uppercase tracking-wider text-text-secondary">
              Peer 그룹
            </div>
            <button
              type="button"
              onClick={() => setPickerMode("peer")}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-bold bg-accent text-canvas hover:bg-accent-hover transition-colors"
            >
              <Plus size={12} />
              회사 추가
            </button>
          </div>
          {peers.length === 0 ? (
            <p className="text-sm text-text-secondary">
              Peer 회사가 없습니다. "회사 추가"를 눌러 비교 그룹을 만드세요.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {peers.map((p) => {
                const enabled = peerEnabled.get(p.id) !== false;
                const isTargetMatch = target?.id === p.id;
                return (
                  <li key={p.id}>
                    <label
                      className={`inline-flex items-center gap-2 pl-2 pr-1 py-1 rounded-md text-sm border transition-colors ${
                        isTargetMatch
                          ? "opacity-50 cursor-not-allowed bg-border/30 border-border"
                          : enabled
                            ? "bg-canvas border-border"
                            : "bg-canvas/50 border-border/50 text-text-secondary"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={enabled && !isTargetMatch}
                        disabled={isTargetMatch}
                        onChange={() => togglePeer(p.id)}
                        className="accent-accent"
                      />
                      <span>{p.name}</span>
                      <ValueChainTagBadges companyId={p.id} size="xs" />
                      <button
                        type="button"
                        onClick={() => removePeer(p.id)}
                        aria-label={`${p.name} 제거`}
                        className="p-0.5 rounded hover:bg-border"
                      >
                        <X size={12} className="text-text-secondary" />
                      </button>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {peers.some((p) => p.id === target?.id) && (
            <p className="mt-2 text-xs text-text-secondary">
              대상 회사로 선택된 회사는 자동으로 평가 그룹에서 제외됩니다.
            </p>
          )}
        </div>

        {/* 대푯값 */}
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-text-secondary mb-2">
            대푯값
          </div>
          <div className="inline-flex rounded-md border border-border overflow-hidden">
            {METHOD_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setMethod(opt.key);
                  setResult(null);
                }}
                className={`px-4 py-2 text-sm font-bold transition-colors ${
                  method === opt.key
                    ? "bg-accent text-canvas"
                    : "bg-surface text-text-primary hover:bg-canvas"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <button
            type="button"
            disabled={!canRun}
            onClick={runEvaluation}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-bold transition-colors ${
              canRun
                ? "bg-accent text-canvas hover:bg-accent-hover"
                : "bg-border text-text-secondary cursor-not-allowed"
            }`}
          >
            {loading ? <LoadingDots size={14} className="text-canvas" /> : <Play size={14} />}
            {loading ? "평가 중..." : "평가 실행"}
          </button>
        </div>
      </section>

      {error && (
        <section className="mb-6 rounded-lg border border-negative/50 bg-surface p-4">
          <div className="text-negative font-bold mb-1">평가 실패</div>
          <div className="text-sm text-text-secondary whitespace-pre-wrap">
            {error}
          </div>
        </section>
      )}

      {result && (
        <ResultView result={result} onExport={handleExport} />
      )}

      <CompanySearchModal
        open={pickerMode !== null}
        onClose={() => setPickerMode(null)}
        onSelect={(c) => {
          if (pickerMode === "target") {
            setTarget(c);
            setResult(null);
          } else if (pickerMode === "peer") {
            addPeer(c);
          }
          setPickerMode(null);
        }}
        alreadyAddedIds={
          new Set(
            pickerMode === "peer"
              ? peers.map((p) => p.id)
              : target
                ? [target.id]
                : [],
          )
        }
      />
    </div>
  );
}

function ResultView({
  result,
  onExport,
}: {
  result: RelativeValuationOutput;
  onExport: () => void;
}) {
  // target 회사 통화 — 결과의 첫 result에서 추정 (보통 KRW)
  const currency = "KRW";

  // target valuation을 클라이언트 캐시에서 가져옴 (거래 사례 계산용)
  // 평가 실행 시 서버에서 같은 데이터를 호출했을 가능성이 높아 보통 즉시 hit.
  // 캐시 miss면 useEffect로 백그라운드 fetch (큐로 처리되므로 안전).
  const [targetValuation, setTargetValuation] = useState<
    ValuationResponse | null
  >(() => getCachedValuation(result.target.id) ?? null);

  useEffect(() => {
    if (targetValuation && targetValuation.company.id === result.target.id) {
      return;
    }
    const cached = getCachedValuation(result.target.id);
    if (cached) {
      setTargetValuation(cached);
      return;
    }
    let cancelled = false;
    fetchValuationCached(result.target.id)
      .then((v) => {
        if (!cancelled) setTargetValuation(v);
      })
      .catch(() => {
        /* 거래 사례 섹션이 안 보이게 될 뿐 */
      });
    return () => {
      cancelled = true;
    };
  }, [result.target.id, targetValuation]);

  // 거래 사례 valuation (5년 이내, target 기준)
  let txValuations: TransactionValuationResult[] = [];
  if (targetValuation) {
    const ev = targetValuation.multiples.current.evComponents;
    const netDebt =
      ev.totalDebt + ev.leaseLiabilities - ev.cash - ev.shortTermInvestments;
    txValuations = getTransactionValuations(result.target.id, {
      marketCap: ev.marketCap,
      netDebt,
    });
  }

  return (
    <>
      <section className="mb-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-text-secondary mb-3">
          평가 결과
        </h2>
        <div className="rounded-lg border border-border bg-surface p-4 mb-3 text-sm space-y-1">
          <div>
            대상:{" "}
            <span className="font-bold text-text-primary">
              {result.target.name}
            </span>
          </div>
          <div>
            Peer 그룹:{" "}
            <span className="text-text-primary">
              {result.peers.map((p) => p.name).join(", ")}
            </span>{" "}
            ({result.peers.length}개사)
          </div>
          <div>
            대푯값:{" "}
            <span className="text-text-primary">
              {result.aggregateMethod === "median"
                ? "중앙값"
                : result.aggregateMethod === "mean"
                  ? "평균"
                  : "Trimmed Mean"}
            </span>
          </div>
          <div className="text-xs text-text-secondary">
            평가 시각: {formatDateTime(result.evaluatedAt)}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-border bg-canvas">
                <th className="text-left px-4 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">
                  Multiple
                </th>
                <th className="text-right px-3 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">
                  Peer 대푯값
                </th>
                <th className="text-right px-3 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">
                  대상 값
                </th>
                <th className="text-right px-3 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">
                  이론 EV
                </th>
                <th className="text-right px-3 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">
                  이론 주가
                </th>
                <th className="text-right px-3 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">
                  현재 주가
                </th>
                <th className="text-right px-3 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">
                  갭(%)
                </th>
                <th className="text-left px-4 py-3 font-bold text-text-secondary text-xs uppercase tracking-wider">
                  평가
                </th>
              </tr>
            </thead>
            <tbody>
              {result.results.map((r) => {
                const peerStr = Number.isFinite(r.peerAggregate)
                  ? formatMultiple(r.peerAggregate)
                  : "—";
                const fund =
                  r.targetFundamentalLabel === "EPS" ||
                  r.targetFundamentalLabel === "BPS"
                    ? formatPrice(r.targetFundamental, currency)
                    : formatCurrency(r.targetFundamental, currency);

                return (
                  <tr
                    key={r.multipleType}
                    className="border-t border-border hover:bg-canvas/40 transition-colors"
                  >
                    <td className="px-4 py-2 font-bold">{r.multipleType}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      <div>{peerStr}</div>
                      <div className="text-[10px] text-text-secondary">
                        (n={r.peerCount})
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      <div>{fund}</div>
                      <div className="text-[10px] text-text-secondary">
                        {r.targetFundamentalLabel}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-text-secondary">
                      {r.theoreticalEV !== undefined
                        ? formatCurrency(r.theoreticalEV, currency)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {formatPrice(r.theoreticalPrice, currency)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {formatPrice(r.currentPrice, currency)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono tabular-nums ${gapClass(r.gap)}`}
                    >
                      {formatGap(r.gap)}
                    </td>
                    <td
                      className={`px-4 py-2 text-sm ${labelClass(r.valuationLabel)}`}
                    >
                      {LABEL_TEXT[r.valuationLabel]}
                    </td>
                  </tr>
                );
              })}
              {txValuations.length > 0 && (
                <>
                  <tr>
                    <td
                      colSpan={8}
                      className="pt-6 pb-2 px-4 text-xs font-bold uppercase tracking-wider text-text-secondary border-t border-border"
                    >
                      지분 거래 사례 ({txValuations.length}건)
                      <TransactionDisclaimer />
                    </td>
                  </tr>
                  {txValuations.map((tx) => (
                    <TransactionValuationRow
                      key={tx.transactionId}
                      tx={tx}
                    />
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {(result.globalWarnings.length > 0 ||
        result.results.some((r) => r.warnings.length > 0)) && (
        <section className="mb-4 rounded-md border border-border bg-surface p-3 text-xs text-text-secondary">
          <div className="font-bold text-text-primary mb-1">⚠ Warnings</div>
          <ul className="list-disc list-inside space-y-0.5">
            {result.globalWarnings.map((w, i) => (
              <li key={`g-${i}`}>{w}</li>
            ))}
            {result.results.flatMap((r) =>
              r.warnings.map((w, i) => (
                <li key={`${r.multipleType}-${i}`}>
                  <span className="font-bold">[{r.multipleType}]</span> {w}
                </li>
              )),
            )}
          </ul>
        </section>
      )}

      <section className="flex justify-end">
        <button
          type="button"
          onClick={onExport}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-bold bg-surface border border-border hover:bg-canvas text-text-primary transition-colors"
        >
          <Download size={14} />
          평가 결과 Excel 다운로드
        </button>
      </section>
    </>
  );
}
