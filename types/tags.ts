import type { ValueChain } from "./classification";

export interface CompanyTags {
  valueChain: ValueChain[];
  updatedAt: string; // ISO 8601
  source: "manual" | "ai"; // 향후 AI 분류 확장 대비
}

export type CompanyTagsMap = Record<string, CompanyTags>;
