"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, GitCompare, Star } from "lucide-react";
import type { Company, FinancialStatement } from "@/lib/data-sources/types";
import { formatDateTime } from "@/lib/formatters";
import { RevenueBarChart } from "@/components/charts/RevenueBarChart";
import { FinancialsTable } from "@/components/financials/FinancialsTable";
import { useWatchlist } from "@/lib/storage/watchlist";
import { ValueChainTagEditor } from "@/components/tags/ValueChainTagEditor";
import { NewsKeywordsEditor } from "@/components/news-keywords/NewsKeywordsEditor";
import { TransactionHistoryEditor } from "@/components/transactions/TransactionHistoryEditor";
import { SelfSnapshotBox } from "@/components/self-snapshot/SelfSnapshotBox";
import { useSelfCompany } from "@/contexts/CompanyContext";

type FsDiv = "CFS" | "OFS";

interface ApiResponse {
  company: Company;
  financials: FinancialStatement[];
  fetchedAt: string;
  warnings?: string[];
}

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: ApiResponse };

export default function CompanyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [fsDiv, setFsDiv] = useState<FsDiv>("CFS");
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const { isInWatchlist, toggle } = useWatchlist();

  useEffect(() => {
    const ac = new AbortController();
    setState({ status: "loading" });
    fetch(`/api/company/${encodeURIComponent(id)}?fsDiv=${fsDiv}`, {
      signal: ac.signal,
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "불러오기 실패");
        return data as ApiResponse;
      })
      .then((data) => setState({ status: "ready", data }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        const message = err instanceof Error ? err.message : String(err);
        setState({ status: "error", message });
      });
    return () => ac.abort();
  }, [id, fsDiv]);

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <div className="mb-6">
        <Link
          href="/search"
          className="inline-flex items-center gap-1 text-sm text-text-secondary hover:text-accent"
        >
          <ArrowLeft size={14} />
          검색으로 돌아가기
        </Link>
      </div>

      {state.status === "loading" && (
        <div className="text-text-secondary py-16 text-center">
          재무제표를 불러오는 중... (처음에는 약 10초 정도 걸릴 수 있습니다)
        </div>
      )}

      {state.status === "error" && (
        <div className="rounded-lg border border-border bg-surface p-6">
          <div className="text-negative font-bold mb-2">불러오기 실패</div>
          <div className="text-sm text-text-secondary whitespace-pre-wrap">
            {state.message}
          </div>
        </div>
      )}

      {state.status === "ready" && (
        <CompanyDetail
          data={state.data}
          fsDiv={fsDiv}
          onFsDivChange={setFsDiv}
          favorite={isInWatchlist(state.data.company.id)}
          onToggleFavorite={() => toggle(state.data.company)}
        />
      )}
    </div>
  );
}

function CompanyDetail({
  data,
  fsDiv,
  onFsDivChange,
  favorite,
  onToggleFavorite,
}: {
  data: ApiResponse;
  fsDiv: FsDiv;
  onFsDivChange: (v: FsDiv) => void;
  favorite: boolean;
  onToggleFavorite: () => void;
}) {
  const { company, financials, fetchedAt, warnings } = data;
  const { selfCompany } = useSelfCompany();
  const isSelfPage = selfCompany?.id === company.id;
  return (
    <>
      <header className="mb-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold mb-2">{company.name}</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-secondary">
              {company.nameEn && <span>{company.nameEn}</span>}
              {company.ticker && (
                <>
                  <span className="text-border">|</span>
                  <span className="font-mono">{company.ticker}</span>
                </>
              )}
              <span className="text-border">|</span>
              <span>{company.country}</span>
              <span className="text-border">|</span>
              <span
                className={`px-2 py-0.5 rounded-full text-xs ${
                  company.isListed
                    ? "bg-positive/30 text-text-primary"
                    : "bg-border text-text-secondary"
                }`}
              >
                {company.isListed ? "상장" : "비상장"}
              </span>
            </div>
            <div className="mt-2 text-xs text-text-secondary">
              마지막 업데이트: {formatDateTime(fetchedAt)}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Link
              href={`/peer-comparison?initialCompany=${encodeURIComponent(company.id)}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-bold bg-accent text-canvas hover:bg-accent-hover transition-colors"
            >
              <GitCompare size={14} />
              이 회사로 Peer 비교 시작
            </Link>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={favorite ? "워치리스트에서 제거" : "워치리스트에 추가"}
              title={favorite ? "워치리스트에서 제거" : "워치리스트에 추가"}
              className="p-2 rounded-md hover:bg-surface transition-all active:scale-95"
            >
              <Star
                size={24}
                className={`transition-colors ${
                  favorite ? "text-accent" : "text-text-secondary"
                }`}
                fill={favorite ? "currentColor" : "none"}
              />
            </button>
          </div>
        </div>
      </header>

      {isSelfPage && (
        <SelfSnapshotBox
          selfCompanyId={company.id}
          selfCompanyName={company.name}
        />
      )}

      <div className="mt-3 mb-6 space-y-4">
        <div>
          <div className="text-xs text-[--color-text-secondary] mb-1.5">
            Value Chain
          </div>
          <ValueChainTagEditor companyId={company.id} />
        </div>
        <NewsKeywordsEditor
          companyId={company.id}
          companyName={company.name}
        />
      </div>

      <div className="mb-6 inline-flex rounded-md border border-border overflow-hidden">
        {(["CFS", "OFS"] as const).map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => onFsDivChange(opt)}
            className={`px-4 py-2 text-sm transition-colors ${
              fsDiv === opt
                ? "bg-accent text-canvas font-bold"
                : "bg-surface text-text-primary hover:bg-canvas"
            }`}
          >
            {opt === "CFS" ? "연결재무제표" : "별도재무제표"}
          </button>
        ))}
      </div>

      <section className="mb-8">
        <h2 className="text-sm font-bold uppercase tracking-wider text-text-secondary mb-3">
          매출 추이
        </h2>
        <div className="rounded-lg border border-border bg-surface p-4">
          <RevenueBarChart data={financials} currency={company.currency} />
        </div>
      </section>

      <section>
        <h2 className="text-sm font-bold uppercase tracking-wider text-text-secondary mb-3">
          5년 재무 요약
        </h2>
        <FinancialsTable data={financials} currency={company.currency} />
      </section>

      <TransactionHistoryEditor companyId={company.id} />

      {warnings && warnings.length > 0 && (
        <DebugNotes notes={warnings} />
      )}
    </>
  );
}

function DebugNotes({ notes }: { notes: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="mt-12 pt-6 border-t border-[var(--color-border)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
      >
        데이터 매핑 정보 {open ? "접기" : "펼치기"} ({notes.length}건)
      </button>
      {open && (
        <div className="mt-3 p-3 bg-[var(--color-surface)] border border-[var(--color-border)] rounded text-xs text-[var(--color-text-secondary)] space-y-1">
          {notes.map((n, i) => (
            <div key={i}>{n}</div>
          ))}
        </div>
      )}
    </section>
  );
}
