import * as XLSX from "xlsx";
import type { Company, FinancialStatement } from "@/lib/data-sources/types";
import type {
  MultipleKey,
  ValuationResponse,
} from "@/lib/types/valuation-api";
import { MULTIPLE_TAB_LABELS } from "@/lib/types/valuation-api";

type Cell = string | number | null;
type Sheet = Cell[][];

interface ExportParams {
  companies: Company[];
  valuations: Map<string, ValuationResponse>;
  selfCompanyId?: string | null;
}

// === 헬퍼 ===
function latestFs(v: ValuationResponse): FinancialStatement | undefined {
  return v.financials
    .slice()
    .sort((a, b) => b.fiscalYear - a.fiscalYear)
    .find((f) => f.revenue !== undefined || f.totalAssets !== undefined);
}

function safeRatio(n?: number, d?: number): number | null {
  if (n === undefined || d === undefined || d === 0 || !Number.isFinite(d)) {
    return null;
  }
  return n / d;
}

function safeNum(n: number | undefined | null): number | null {
  return n === undefined || n === null || !Number.isFinite(n) ? null : n;
}

function yoyPct(curr?: number, prev?: number): number | null {
  if (curr === undefined || prev === undefined || prev === 0) return null;
  return ((curr - prev) / Math.abs(prev)) * 100;
}

function cagrPct(values: Array<{ year: number; v: number }>): number | null {
  if (values.length < 2) return null;
  const sorted = values.slice().sort((a, b) => a.year - b.year);
  const start = sorted[0].v;
  const end = sorted[sorted.length - 1].v;
  const years = sorted[sorted.length - 1].year - sorted[0].year;
  if (start <= 0 || years <= 0) return null;
  return (Math.pow(end / start, 1 / years) - 1) * 100;
}

// === 시트 빌더 ===
function buildSummarySheet(params: ExportParams): Sheet {
  const { companies, valuations, selfCompanyId } = params;
  const today = new Date().toISOString().slice(0, 10);
  const selfName =
    companies.find((c) => c.id === selfCompanyId)?.name ?? "(미지정)";

  const sheet: Sheet = [
    ["Peer 비교 분석"],
    ["작성일", today],
    ["자사", selfName],
    [],
  ];

  // 컬럼 헤더: 항목 | 회사1 | 회사2 | ...
  const headerRow: Cell[] = [
    "항목",
    ...companies.map((c) =>
      c.id === selfCompanyId ? `${c.name} ⭐ (자사)` : c.name,
    ),
  ];
  sheet.push(headerRow);

  type RowSpec = {
    label: string;
    getter: (v: ValuationResponse) => Cell;
  };

  const rows: Array<RowSpec | { divider: string }> = [
    { divider: "기본 정보" },
    {
      label: "시가총액",
      getter: (v) => safeNum(v.snapshot.marketCap),
    },
    { label: "통화", getter: (v) => v.snapshot.currency },

    { divider: "매출 & 성장" },
    {
      label: "매출 (최근)",
      getter: (v) => safeNum(latestFs(v)?.revenue),
    },
    {
      label: "매출 성장률 YoY (%)",
      getter: (v) => {
        const sorted = v.financials
          .filter((f) => f.revenue !== undefined)
          .sort((a, b) => b.fiscalYear - a.fiscalYear);
        return safeNum(yoyPct(sorted[0]?.revenue, sorted[1]?.revenue));
      },
    },
    {
      label: "매출 5년 CAGR (%)",
      getter: (v) =>
        safeNum(
          cagrPct(
            v.financials
              .filter((f) => f.revenue !== undefined && f.revenue > 0)
              .map((f) => ({ year: f.fiscalYear, v: f.revenue as number })),
          ),
        ),
    },

    { divider: "수익성" },
    {
      label: "영업이익",
      getter: (v) => safeNum(latestFs(v)?.operatingIncome),
    },
    {
      label: "영업이익률 (%)",
      getter: (v) => {
        const fs = latestFs(v);
        const r = safeRatio(fs?.operatingIncome, fs?.revenue);
        return r === null ? null : r * 100;
      },
    },
    { label: "EBITDA", getter: (v) => safeNum(latestFs(v)?.ebitda) },
    {
      label: "EBITDA 마진 (%)",
      getter: (v) => {
        const fs = latestFs(v);
        const r = safeRatio(fs?.ebitda, fs?.revenue);
        return r === null ? null : r * 100;
      },
    },
    { label: "순이익", getter: (v) => safeNum(latestFs(v)?.netIncome) },
    {
      label: "순이익률 (%)",
      getter: (v) => {
        const fs = latestFs(v);
        const r = safeRatio(fs?.netIncome, fs?.revenue);
        return r === null ? null : r * 100;
      },
    },

    { divider: "재무 건전성" },
    { label: "총자산", getter: (v) => safeNum(latestFs(v)?.totalAssets) },
    {
      label: "총부채",
      getter: (v) => safeNum(latestFs(v)?.totalLiabilities),
    },
    { label: "자본", getter: (v) => safeNum(latestFs(v)?.totalEquity) },
    {
      label: "부채비율 (%)",
      getter: (v) => {
        const fs = latestFs(v);
        const r = safeRatio(fs?.totalLiabilities, fs?.totalEquity);
        return r === null ? null : r * 100;
      },
    },
    {
      label: "순부채/EBITDA",
      getter: (v) => {
        const ev = v.multiples.current.evComponents;
        const ebitda = latestFs(v)?.ebitda;
        if (!ebitda) return null;
        return (ev.totalDebt - ev.cash - ev.shortTermInvestments) / ebitda;
      },
    },

    { divider: "현금흐름" },
    {
      label: "영업활동 현금흐름",
      getter: (v) => safeNum(latestFs(v)?.operatingCashFlow),
    },
    { label: "CapEx", getter: (v) => safeNum(latestFs(v)?.capex) },
    {
      label: "Free Cash Flow",
      getter: (v) => safeNum(latestFs(v)?.freeCashFlow),
    },

    { divider: "상대가치" },
    {
      label: "EV",
      getter: (v) => safeNum(v.multiples.current.enterpriseValue),
    },
    {
      label: "EV/EBITDA",
      getter: (v) => safeNum(v.multiples.current.evToEbitda),
    },
    {
      label: "EV/Sales",
      getter: (v) => safeNum(v.multiples.current.evToSales),
    },
    { label: "PER", getter: (v) => safeNum(v.multiples.current.per) },
    { label: "PBR", getter: (v) => safeNum(v.multiples.current.pbr) },
  ];

  for (const r of rows) {
    if ("divider" in r) {
      sheet.push([r.divider]);
      continue;
    }
    const row: Cell[] = [r.label];
    for (const c of companies) {
      const v = valuations.get(c.id);
      row.push(v ? r.getter(v) : null);
    }
    sheet.push(row);
  }

  return sheet;
}

function buildFinancialsSheet(
  company: Company,
  v: ValuationResponse | undefined,
): Sheet {
  if (!v) {
    return [["데이터 없음"]];
  }
  const years = v.financials
    .map((f) => f.fiscalYear)
    .sort((a, b) => a - b);

  const sheet: Sheet = [
    [`재무제표 — ${company.name}`],
    ["통화", v.snapshot.currency],
    [],
    ["항목", ...years],
  ];

  type Row = {
    label: string;
    getter: (f: FinancialStatement) => Cell;
  };

  const get = (
    f: FinancialStatement,
    key: keyof FinancialStatement,
  ): Cell => {
    const v = f[key];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };

  const rows: Array<Row | { divider: string }> = [
    { divider: "손익계산서" },
    { label: "매출", getter: (f) => get(f, "revenue") },
    { label: "매출원가", getter: (f) => get(f, "costOfSales") },
    { label: "매출총이익", getter: (f) => get(f, "grossProfit") },
    { label: "판관비", getter: (f) => get(f, "sga") },
    { label: "영업이익", getter: (f) => get(f, "operatingIncome") },
    {
      label: "영업이익률 (%)",
      getter: (f) => {
        const r = safeRatio(f.operatingIncome, f.revenue);
        return r === null ? null : r * 100;
      },
    },
    { label: "감가상각비", getter: (f) => get(f, "depreciation") },
    { label: "무형자산상각비", getter: (f) => get(f, "amortization") },
    { label: "D&A 합계", getter: (f) => get(f, "depreciationAmortization") },
    { label: "EBITDA", getter: (f) => get(f, "ebitda") },
    {
      label: "EBITDA 마진 (%)",
      getter: (f) => {
        const r = safeRatio(f.ebitda, f.revenue);
        return r === null ? null : r * 100;
      },
    },
    { label: "순이익", getter: (f) => get(f, "netIncome") },
    {
      label: "순이익률 (%)",
      getter: (f) => {
        const r = safeRatio(f.netIncome, f.revenue);
        return r === null ? null : r * 100;
      },
    },

    { divider: "재무상태표" },
    { label: "자산총계", getter: (f) => get(f, "totalAssets") },
    { label: "부채총계", getter: (f) => get(f, "totalLiabilities") },
    { label: "자본총계", getter: (f) => get(f, "totalEquity") },
    { label: "현금성자산", getter: (f) => get(f, "cash") },
    { label: "단기금융상품", getter: (f) => get(f, "shortTermInvestments") },
    { label: "총차입금", getter: (f) => get(f, "totalDebt") },

    { divider: "현금흐름표" },
    { label: "영업활동CF", getter: (f) => get(f, "operatingCashFlow") },
    { label: "투자활동CF", getter: (f) => get(f, "investingCashFlow") },
    { label: "재무활동CF", getter: (f) => get(f, "financingCashFlow") },
    { label: "CapEx", getter: (f) => get(f, "capex") },
    { label: "Free Cash Flow", getter: (f) => get(f, "freeCashFlow") },
  ];

  // YoY 성장률 (별도 행)
  const yoyRow: Row = {
    label: "매출성장률 YoY (%)",
    getter: () => null,
  };

  const computeRow = (label: string, valuesByYear: Map<number, Cell>): Cell[] => {
    const row: Cell[] = [label];
    for (const y of years) row.push(valuesByYear.get(y) ?? null);
    return row;
  };

  // 일반 행
  for (const r of rows) {
    if ("divider" in r) {
      sheet.push([r.divider]);
      continue;
    }
    const m = new Map<number, Cell>();
    for (const f of v.financials) m.set(f.fiscalYear, r.getter(f));
    sheet.push(computeRow(r.label, m));
  }

  // YoY 매출성장률 (마지막에)
  const yoyMap = new Map<number, Cell>();
  const sortedFs = v.financials
    .slice()
    .sort((a, b) => a.fiscalYear - b.fiscalYear);
  for (let i = 0; i < sortedFs.length; i++) {
    const curr = sortedFs[i];
    const prev = i > 0 ? sortedFs[i - 1] : undefined;
    yoyMap.set(curr.fiscalYear, safeNum(yoyPct(curr.revenue, prev?.revenue)));
  }
  // 빈 줄 + YoY 행
  sheet.push([]);
  sheet.push(computeRow(yoyRow.label, yoyMap));

  return sheet;
}

// Multiple별 단일 시트: 회사 행 × (연도 + "최근") 컬럼 (UI MultiplesTable과 동일 구조)
function buildSingleMultipleSheet(
  params: ExportParams,
  metric: MultipleKey,
): Sheet {
  const { companies, valuations, selfCompanyId } = params;

  const yearSet = new Set<number>();
  for (const c of companies) {
    const v = valuations.get(c.id);
    if (!v) continue;
    for (const h of v.multiples.historical) yearSet.add(h.year);
  }
  const years = Array.from(yearSet).sort((a, b) => a - b);

  const sheet: Sheet = [
    [MULTIPLE_TAB_LABELS[metric]],
    [],
    ["회사", ...years.map((y): Cell => y), "최근"],
  ];

  const sanitize = (n: number | null | undefined): Cell =>
    n === null || n === undefined || !Number.isFinite(n) ? null : n;

  for (const c of companies) {
    const v = valuations.get(c.id);
    const label = c.id === selfCompanyId ? `${c.name} ⭐` : c.name;
    const row: Cell[] = [label];

    const histByYear = new Map<number, number | null>();
    for (const h of v?.multiples.historical ?? []) {
      histByYear.set(h.year, sanitize(h[metric] as number | null | undefined) as number | null);
    }
    for (const y of years) {
      row.push(histByYear.get(y) ?? null);
    }

    // "최근" — current 우선, 없으면 historical 최신 non-null
    let latest: number | null = sanitize(
      v?.multiples.current[metric] as number | null | undefined,
    ) as number | null;
    if (latest === null) {
      const sorted = (v?.multiples.historical ?? [])
        .slice()
        .sort((a, b) => b.year - a.year);
      for (const h of sorted) {
        const val = sanitize(h[metric] as number | null | undefined) as
          | number
          | null;
        if (val !== null) {
          latest = val;
          break;
        }
      }
    }
    row.push(latest);
    sheet.push(row);
  }

  return sheet;
}

// 상세 시트: 회사-multiple별로 한 행 (분석 가공용)
function buildMultiplesTimeSeriesSheet(params: ExportParams): Sheet {
  const { companies, valuations } = params;

  // 모든 연도 수집
  const yearSet = new Set<number>();
  for (const c of companies) {
    const v = valuations.get(c.id);
    if (!v) continue;
    for (const h of v.multiples.historical) yearSet.add(h.year);
  }
  const years = Array.from(yearSet).sort((a, b) => a - b);

  const sheet: Sheet = [
    ["Multiples 시계열"],
    [],
    ["회사", "지표", ...years],
  ];

  const metrics: Array<{ key: MultipleKey; label: string }> = [
    { key: "evToEbitda", label: MULTIPLE_TAB_LABELS.evToEbitda },
    { key: "evToSales", label: MULTIPLE_TAB_LABELS.evToSales },
    { key: "per", label: MULTIPLE_TAB_LABELS.per },
    { key: "pbr", label: MULTIPLE_TAB_LABELS.pbr },
  ];

  type HistPoint = ValuationResponse["multiples"]["historical"][number];
  for (const c of companies) {
    const v = valuations.get(c.id);
    const histByYear = new Map<number, HistPoint>();
    if (v) {
      for (const h of v.multiples.historical) histByYear.set(h.year, h);
    }
    for (const m of metrics) {
      const row: Cell[] = [c.name, m.label];
      for (const y of years) {
        const point = histByYear.get(y);
        const val = point ? point[m.key] : null;
        row.push(
          val === null || val === undefined || !Number.isFinite(val)
            ? null
            : val,
        );
      }
      sheet.push(row);
    }
  }

  return sheet;
}

// === 메인 함수 ===
export function exportPeerComparison(params: ExportParams): void {
  const { companies, valuations } = params;
  const wb = XLSX.utils.book_new();

  // 1. Summary
  const summaryWs = XLSX.utils.aoa_to_sheet(buildSummarySheet(params));
  // 첫 컬럼 폭 + 데이터 컬럼 폭 설정
  summaryWs["!cols"] = [
    { wch: 22 },
    ...companies.map(() => ({ wch: 18 })),
  ];
  XLSX.utils.book_append_sheet(wb, summaryWs, "Summary");

  // 2. 회사별 재무제표
  for (const c of companies) {
    const ws = XLSX.utils.aoa_to_sheet(
      buildFinancialsSheet(c, valuations.get(c.id)),
    );
    ws["!cols"] = [{ wch: 22 }, ...Array(5).fill({ wch: 16 })];
    // 시트명은 31자 제한 + 일부 문자 금지
    const safeName = `재무제표-${c.name}`
      .replace(/[\\/?*[\]:]/g, "")
      .slice(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  }

  // 3-a. Multiple별 시트 4개 (UI 토글과 같은 구조)
  const metricSheetNames: Record<MultipleKey, string> = {
    evToEbitda: "EV_EBITDA",
    evToSales: "EV_Sales",
    per: "PER",
    pbr: "PBR",
  };
  for (const metric of ["evToEbitda", "evToSales", "per", "pbr"] as const) {
    const ws = XLSX.utils.aoa_to_sheet(
      buildSingleMultipleSheet(params, metric),
    );
    ws["!cols"] = [{ wch: 20 }, ...Array(10).fill({ wch: 10 })];
    XLSX.utils.book_append_sheet(wb, ws, metricSheetNames[metric]);
  }

  // 3-b. Multiples (상세) — 회사-multiple별 분석 가공용 (기존 유지)
  const detailMulWs = XLSX.utils.aoa_to_sheet(
    buildMultiplesTimeSeriesSheet(params),
  );
  detailMulWs["!cols"] = [
    { wch: 18 },
    { wch: 14 },
    ...Array(10).fill({ wch: 10 }),
  ];
  XLSX.utils.book_append_sheet(wb, detailMulWs, "Multiples (상세)");

  // 다운로드
  const date = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `peer-comparison-${date}.xlsx`);
}
