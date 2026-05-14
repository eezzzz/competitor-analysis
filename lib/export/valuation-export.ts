import * as XLSX from "xlsx";
import type { RelativeValuationOutput } from "@/lib/valuation/relative-valuation";

type Cell = string | number | null;

const LABEL_TEXT: Record<string, string> = {
  very_undervalued: "매우 저평가",
  undervalued: "저평가",
  fair: "적정",
  overvalued: "고평가",
  very_overvalued: "매우 고평가",
};

const METHOD_LABEL: Record<string, string> = {
  median: "중앙값",
  mean: "평균",
  trimmed_mean: "Trimmed Mean (상하 10% 제외)",
};

function safe(v: number | undefined | null): Cell {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  return v;
}

export function exportRelativeValuation(
  output: RelativeValuationOutput,
): void {
  const wb = XLSX.utils.book_new();

  const rows: Cell[][] = [
    ["상대가치평가 결과"],
    ["평가 시각", output.evaluatedAt],
    [],
    ["대상", output.target.name, output.target.id],
    [
      "Peer 그룹",
      output.peers.map((p) => p.name).join(", "),
    ],
    ["대푯값", METHOD_LABEL[output.aggregateMethod] ?? output.aggregateMethod],
    [],
    [
      "Multiple",
      "Peer 대푯값",
      "유효 peer 수",
      "대상 fundamental",
      "대상 fundamental 라벨",
      "이론 EV",
      "이론 시총",
      "이론 주가",
      "현재 주가",
      "갭(%)",
      "평가",
    ],
  ];

  for (const r of output.results) {
    rows.push([
      r.multipleType,
      safe(r.peerAggregate),
      r.peerCount,
      safe(r.targetFundamental),
      r.targetFundamentalLabel,
      safe(r.theoreticalEV),
      safe(r.theoreticalMarketCap),
      safe(r.theoreticalPrice),
      safe(r.currentPrice),
      safe(r.gap),
      LABEL_TEXT[r.valuationLabel] ?? r.valuationLabel,
    ]);
  }

  rows.push([], ["Warnings (전체)"]);
  for (const w of output.globalWarnings) rows.push([w]);

  for (const r of output.results) {
    if (r.warnings.length > 0) {
      rows.push([], [`${r.multipleType} warnings`]);
      for (const w of r.warnings) rows.push([w]);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [
    { wch: 14 }, // Multiple
    { wch: 12 }, // Peer 대푯값
    { wch: 12 }, // 유효 peer 수
    { wch: 16 }, // 대상 fundamental
    { wch: 18 }, // fundamental 라벨
    { wch: 16 }, // 이론 EV
    { wch: 16 }, // 이론 시총
    { wch: 14 }, // 이론 주가
    { wch: 14 }, // 현재 주가
    { wch: 10 }, // 갭(%)
    { wch: 14 }, // 평가
  ];
  XLSX.utils.book_append_sheet(wb, ws, "Summary");

  const date = output.evaluatedAt.slice(0, 10).replace(/-/g, "");
  const safeId = output.target.id.replace(/[\\/?*[\]:]/g, "");
  XLSX.writeFile(wb, `relative-valuation-${safeId}-${date}.xlsx`);
}
