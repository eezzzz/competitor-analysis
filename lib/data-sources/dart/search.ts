import type { Company } from "../types";
import { loadCorpCodes, type DartCorpCode } from "./corp-code";

export interface SearchOptions {
  listedOnly?: boolean;
  limit?: number;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, "");
}

type MatchScore = 0 | 1 | 2 | 3; // 0: no match, 1: contains, 2: starts-with, 3: exact

function scoreField(field: string | undefined, q: string): MatchScore {
  if (!field) return 0;
  const f = normalize(field);
  if (!f) return 0;
  if (f === q) return 3;
  if (f.startsWith(q)) return 2;
  if (f.includes(q)) return 1;
  return 0;
}

function bestScore(row: DartCorpCode, q: string): MatchScore {
  return Math.max(
    scoreField(row.corp_name, q),
    scoreField(row.corp_eng_name, q),
    scoreField(row.stock_code, q),
  ) as MatchScore;
}

function toCompany(row: DartCorpCode): Company {
  const isListed = !!row.stock_code;
  return {
    id: isListed ? `KR-${row.stock_code}` : `KR-CORP-${row.corp_code}`,
    name: row.corp_name,
    nameEn: row.corp_eng_name,
    country: "KR",
    ticker: row.stock_code ? `${row.stock_code}.KS` : undefined,
    currency: "KRW",
    isListed,
    dataSource: "DART",
  };
}

export async function searchDartCompanies(
  query: string,
  options: SearchOptions = {},
): Promise<Company[]> {
  const { listedOnly = false, limit = 50 } = options;
  const q = normalize(query);
  if (!q) return [];

  const codes = await loadCorpCodes();

  const scored: Array<{ row: DartCorpCode; score: MatchScore }> = [];
  for (const row of codes) {
    if (listedOnly && !row.stock_code) continue;
    const score = bestScore(row, q);
    if (score > 0) scored.push({ row, score });
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    const aListed = a.row.stock_code ? 1 : 0;
    const bListed = b.row.stock_code ? 1 : 0;
    if (aListed !== bListed) return bListed - aListed;
    return a.row.corp_name.localeCompare(b.row.corp_name, "ko");
  });

  return scored.slice(0, limit).map(({ row }) => toCompany(row));
}
