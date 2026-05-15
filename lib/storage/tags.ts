import type { ValueChain } from "@/types/classification";
import type { CompanyTags, CompanyTagsMap } from "@/types/tags";

export const COMPANY_TAGS_KEY = "company-tags";

function readAll(): CompanyTagsMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(COMPANY_TAGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as CompanyTagsMap;
    }
    return {};
  } catch {
    return {};
  }
}

function writeAll(map: CompanyTagsMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COMPANY_TAGS_KEY, JSON.stringify(map));
  } catch {
    // localStorage 쿼터 초과 등 — 조용히 무시 (검색/표시 기능엔 영향 없음)
  }
}

export function getCompanyTags(companyId: string): CompanyTags | null {
  const all = readAll();
  return all[companyId] ?? null;
}

export function setCompanyTags(
  companyId: string,
  tags: ValueChain[],
  source: "manual" | "ai" = "manual",
): void {
  const all = readAll();
  all[companyId] = {
    valueChain: tags,
    updatedAt: new Date().toISOString(),
    source,
  };
  writeAll(all);
}

export function getAllTags(): CompanyTagsMap {
  return readAll();
}

export function clearCompanyTags(companyId: string): void {
  const all = readAll();
  delete all[companyId];
  writeAll(all);
}
