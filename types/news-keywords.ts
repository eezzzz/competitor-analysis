export interface CompanyNewsKeywords {
  keywords: string[]; // 사용자 입력 칩 배열
  mergeWithAliases: boolean; // true=정적 매핑과 합쳐서 검색 / false=사용자 키워드만
  updatedAt: string; // ISO 8601
}

// 키: companyId (예: "KR-036460")
export type CompanyNewsKeywordsMap = Record<string, CompanyNewsKeywords>;
