// Value Chain
export type ValueChain =
  | 'Upstream'
  | 'Midstream'
  | 'Downstream'
  | 'Trading'
  | 'Services';

// Products
export type Product =
  | 'LNG'
  | 'PNG'
  | 'NGL'
  | 'LPG'
  | 'Crude Oil'
  | 'Refined Products' // 가솔린, 디젤, 제트유 통합
  | 'Naphtha'
  | 'Petrochemicals_C2' // 에틸렌, PE, EG, SM 등
  | 'Petrochemicals_C3' // 프로필렌, PP, PO, AA 등
  | 'Petrochemicals_Others'; // BTX, C4 등

// Geography - Global Regions
export type GeographyGlobal =
  | 'NEA' // 동북아 (한·중·일·대만·몽골)
  | 'SEA' // 동남아 (아세안 10개국)
  | 'MENA' // 중동 + 북아프리카 (튀르키예 포함)
  | 'Russia_CIS' // 러시아 + 독립국가연합
  | 'Europe' // EU + 영국 + 노르웨이 + 스위스 (러시아 제외)
  | 'North America' // 미국, 캐나다, 멕시코
  | 'South America' // 브라질, 아르헨티나, 콜롬비아, 칠레 등
  | 'Sub-Saharan Africa' // MENA 제외한 아프리카
  | 'Oceania'; // 호주, 뉴질랜드, PNG 등

// ISO 2자리 국가 코드
export type CountryCode = string;

// 회사 분류 결과
export interface CompanyClassification {
  companyId: string;

  // 각 카테고리는 비중(0-100, 합 100)
  valueChain: Record<ValueChain, number>;
  products: Record<Product, number>;

  geography: {
    type: 'Global' | 'Local' | 'Mixed';
    globalRegions: GeographyGlobal[];
    localCountries: CountryCode[];
  };

  primaryFocus: string; // AI가 한 줄 요약 (예: "LPG Trading & Distribution")
  confidence: number; // 0-1, AI 분류 신뢰도
  sourceQuotes: string[]; // 사업보고서에서 발췌한 근거 인용

  lastUpdated: string; // ISO date
  userModified: boolean; // 사용자가 수정한 적 있는지
}

// 사용자 수정 이력 (AI 학습용)
export interface ClassificationModification {
  companyId: string;
  modifiedAt: string;
  before: Partial<CompanyClassification>;
  after: Partial<CompanyClassification>;
  userNote?: string; // 사용자가 왜 수정했는지 (선택)
}
