import type {
  CompanyNewsKeywords,
  CompanyNewsKeywordsMap,
} from "@/types/news-keywords";

export const COMPANY_NEWS_KEYWORDS_KEY = "company-news-keywords";

const DEFAULT_VALUE: CompanyNewsKeywords = {
  keywords: [],
  mergeWithAliases: true,
  updatedAt: new Date(0).toISOString(),
};

function readAll(): CompanyNewsKeywordsMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(COMPANY_NEWS_KEYWORDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as CompanyNewsKeywordsMap;
    }
    return {};
  } catch {
    return {};
  }
}

function writeAll(map: CompanyNewsKeywordsMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      COMPANY_NEWS_KEYWORDS_KEY,
      JSON.stringify(map),
    );
  } catch {
    // 쿼터 초과 등 — 조용히 무시
  }
}

export function getAllKeywords(): CompanyNewsKeywordsMap {
  return readAll();
}

export function getKeywords(companyId: string): CompanyNewsKeywords {
  const all = readAll();
  return all[companyId] ?? DEFAULT_VALUE;
}

export function setKeywords(
  companyId: string,
  value: CompanyNewsKeywords,
): void {
  const all = readAll();
  all[companyId] = {
    ...value,
    updatedAt: new Date().toISOString(),
  };
  writeAll(all);
}

export function clearKeywords(companyId: string): void {
  const all = readAll();
  delete all[companyId];
  writeAll(all);
}
