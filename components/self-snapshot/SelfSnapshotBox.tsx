"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  clearSnapshotCache,
  fetchSnapshotData,
  matchPeersByVC,
  type PeerMatchResult,
  type SnapshotResult,
} from "@/lib/self-snapshot";

interface Props {
  selfCompanyId: string;
  selfCompanyName: string;
}

export function SelfSnapshotBox({ selfCompanyId, selfCompanyName }: Props) {
  const [peerResult, setPeerResult] = useState<PeerMatchResult | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(forceRefresh = false) {
    setError(null);
    if (forceRefresh) {
      setRefreshing(true);
      clearSnapshotCache();
    } else {
      setLoading(true);
    }

    try {
      const peers = matchPeersByVC(selfCompanyId);
      setPeerResult(peers);

      if (peers.peers.length > 0) {
        const data = await fetchSnapshotData(
          selfCompanyId,
          selfCompanyName,
          peers.peers,
        );
        setSnapshot(data);
      } else {
        setSnapshot(null);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    load(false);
    // selfCompanyName은 안정적이고 selfCompanyId만 트리거 의미
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selfCompanyId]);

  return (
    <section
      className="mb-6 p-5 rounded-lg border bg-[var(--color-surface)] border-[var(--color-border)]"
      aria-label="자사 스냅샷"
    >
      <header className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            자사 스냅샷 — {selfCompanyName}
          </h2>
          <div className="text-xs text-[var(--color-text-secondary)] mt-1">
            <PeerSummary peerResult={peerResult} />
          </div>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={refreshing || loading}
          className="shrink-0 px-2 py-1 text-xs rounded border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-canvas)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          aria-label="새로고침"
        >
          {refreshing ? "갱신 중..." : "↻ 새로고침"}
        </button>
      </header>

      {error && (
        <div className="text-sm text-[var(--color-negative)] mb-3">
          ⚠ {error}
        </div>
      )}

      <SnapshotBody
        peerResult={peerResult}
        snapshot={snapshot}
        loading={loading}
      />

      {snapshot && snapshot.peers.length > 0 && (
        <footer className="mt-4 pt-3 border-t border-[var(--color-border)] flex gap-3 flex-wrap text-sm">
          <Link
            href="/peer-comparison"
            className="text-[var(--color-text-primary)] hover:text-[var(--color-accent)] transition-colors"
          >
            상세 Peer 비교 →
          </Link>
          <Link
            href="/valuation"
            className="text-[var(--color-text-primary)] hover:text-[var(--color-accent)] transition-colors"
          >
            valuation 실행 →
          </Link>
        </footer>
      )}
    </section>
  );
}

// ====== Peer 요약 텍스트 ======

function PeerSummary({ peerResult }: { peerResult: PeerMatchResult | null }) {
  if (!peerResult) return <span>로딩 중...</span>;

  if (peerResult.unmatchedReason === "no-self-vc") {
    return (
      <span>
        자사의 Value Chain 태그를 먼저 설정해 주세요. (아래 태그 영역에서 설정 가능)
      </span>
    );
  }

  if (peerResult.unmatchedReason === "no-watchlist") {
    return (
      <span>
        워치리스트에 회사를 추가하면 자동으로 peer가 매칭됩니다.{" "}
        <Link
          href="/search"
          className="underline hover:text-[var(--color-accent)]"
        >
          회사 검색 →
        </Link>
      </span>
    );
  }

  if (peerResult.unmatchedReason === "no-matching-peer") {
    return (
      <span>
        Value Chain 태그({peerResult.selfVC.join(", ")})가 일치하는 peer가
        워치리스트에 없습니다.
      </span>
    );
  }

  const peers = peerResult.peers;
  const names = peers
    .slice(0, 3)
    .map((p) => p.companyName)
    .join(", ");
  const extra = peers.length > 3 ? ` 외 ${peers.length - 3}개` : "";

  return (
    <>
      <div>
        Peer {peers.length}개: {names}
        {extra}
      </div>
      <div>V/C: {peerResult.selfVC.join(", ")} 기준</div>
    </>
  );
}

// ====== 본문 ======

function SnapshotBody({
  peerResult,
  snapshot,
  loading,
}: {
  peerResult: PeerMatchResult | null;
  snapshot: SnapshotResult | null;
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="text-sm text-[var(--color-text-secondary)] py-6 text-center">
        지표 계산 중...
      </div>
    );
  }

  // 안내 메시지는 PeerSummary가 이미 출력
  if (!peerResult || peerResult.unmatchedReason !== null) return null;

  if (!snapshot) {
    return (
      <div className="text-sm text-[var(--color-text-secondary)] py-6 text-center">
        데이터를 불러오지 못했습니다.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <MetricCard
        label="EV/EBITDA"
        self={snapshot.self.evEbitda}
        peer={snapshot.medians.evEbitda}
        peerCount={snapshot.peerCountByMetric.evEbitda}
        type="multiple"
        directionWhenLower="positive"
      />
      <MetricCard
        label="영업이익률"
        self={snapshot.self.operatingMargin}
        peer={snapshot.medians.operatingMargin}
        peerCount={snapshot.peerCountByMetric.operatingMargin}
        type="percent"
        directionWhenLower="negative"
      />
      <MetricCard
        label="부채비율"
        self={snapshot.self.debtRatio}
        peer={snapshot.medians.debtRatio}
        peerCount={snapshot.peerCountByMetric.debtRatio}
        type="percent"
        directionWhenLower="positive"
      />
      <MetricCard
        label="매출 YoY"
        self={snapshot.self.revenueYoY}
        peer={snapshot.medians.revenueYoY}
        peerCount={snapshot.peerCountByMetric.revenueYoY}
        type="percent"
        directionWhenLower="negative"
      />
    </div>
  );
}

// ====== Metric Card ======

interface MetricCardProps {
  label: string;
  self: number | null;
  peer: number | null;
  peerCount: number;
  type: "multiple" | "percent";
  // 자사가 peer보다 "낮을 때" 양호한가/주의인가
  directionWhenLower: "positive" | "negative";
}

function MetricCard({
  label,
  self,
  peer,
  peerCount,
  type,
  directionWhenLower,
}: MetricCardProps) {
  const judgment = judge(self, peer, directionWhenLower);
  const judgmentColor =
    judgment.kind === "positive"
      ? "var(--color-accent)"
      : judgment.kind === "negative"
        ? "var(--color-negative)"
        : "var(--color-text-secondary)";

  return (
    <div className="p-3 rounded border bg-[var(--color-canvas)] border-[var(--color-border)]">
      <div className="text-xs text-[var(--color-text-secondary)] mb-1">
        {label}
      </div>
      <div className="text-lg font-semibold text-[var(--color-text-primary)]">
        {formatValue(self, type)}
      </div>
      <div className="text-xs text-[var(--color-text-secondary)] mt-1">
        vs {formatValue(peer, type)}
        {peerCount > 0 && <span className="opacity-70"> ({peerCount}개)</span>}
      </div>
      {judgment.kind !== "na" && (
        <div
          className="mt-1.5 text-xs flex items-center gap-1"
          style={{ color: judgmentColor }}
        >
          <span>{judgment.arrow}</span>
          <span>{judgment.diff}</span>
        </div>
      )}
      {judgment.label && (
        <div
          className="text-xs font-medium"
          style={{ color: judgmentColor }}
        >
          {judgment.label}
        </div>
      )}
    </div>
  );
}

// ====== 포맷팅 ======

function formatValue(v: number | null, type: "multiple" | "percent"): string {
  if (v === null || !Number.isFinite(v)) return "—";
  if (type === "multiple") return `${v.toFixed(1)}x`;
  return `${(v * 100).toFixed(1)}%`;
}

interface Judgment {
  kind: "positive" | "negative" | "neutral" | "na";
  arrow: string;
  diff: string;
  label: string;
}

function judge(
  self: number | null,
  peer: number | null,
  directionWhenLower: "positive" | "negative",
): Judgment {
  if (
    self === null ||
    peer === null ||
    !Number.isFinite(self) ||
    !Number.isFinite(peer)
  ) {
    return { kind: "na", arrow: "", diff: "", label: "" };
  }

  // peer가 0에 가까우면 비율 계산 불안정 → 절대 차이만 사용
  const absDiff = self - peer;
  const relDiff = Math.abs(peer) > 0.001 ? absDiff / Math.abs(peer) : 0;

  // ±10% 이내는 비슷 (neutral)
  const threshold = 0.1;
  if (Math.abs(relDiff) < threshold) {
    return { kind: "neutral", arrow: "≈", diff: "peer 수준", label: "비슷" };
  }

  const isLower = self < peer;
  const isPositive =
    (isLower && directionWhenLower === "positive") ||
    (!isLower && directionWhenLower === "negative");

  const arrow = isLower ? "↓" : "↑";
  const pctText = `${Math.abs(relDiff * 100).toFixed(0)}%`;

  return {
    kind: isPositive ? "positive" : "negative",
    arrow,
    diff: pctText,
    label: isPositive ? "양호" : "주의",
  };
}
