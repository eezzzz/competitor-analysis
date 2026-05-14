// 통합 회사 ID 형식: "KR-005930" (국가코드-원본ID)
export type UnifiedCompanyId = string;

export interface Company {
  id: UnifiedCompanyId; // "KR-005930"
  name: string; // "삼성전자"
  nameEn?: string; // "Samsung Electronics"
  country: string; // ISO 2자리: "KR"
  ticker?: string; // "005930.KS" 등
  industry?: string;
  marketCap?: number; // 시가총액 (원 통화)
  currency: string; // "KRW", "USD", "JPY" 등
  isListed: boolean;
  dataSource: string; // "DART", "SEC", "EDINET" 등
}

// 표준화된 재무제표 (통화는 원 통화 유지)
export interface FinancialStatement {
  companyId: UnifiedCompanyId;
  fiscalYear: number; // 회계연도 (예: 2024)
  fiscalPeriod: 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'H1' | 'H2' | 'FY';
  reportType: 'Consolidated' | 'Separate'; // 연결/별도
  currency: string;

  // 손익계산서
  revenue?: number;
  costOfSales?: number;
  grossProfit?: number;
  sga?: number; // 판매비와관리비
  operatingIncome?: number;
  ebitda?: number;
  netIncome?: number;

  // 재무상태표
  totalAssets?: number;
  totalLiabilities?: number;
  totalEquity?: number;
  cash?: number;
  shortTermInvestments?: number; // 단기금융상품
  shortTermBorrowings?: number; // 단기차입금 (단독)
  longTermBorrowings?: number; // 장기차입금 (단독)
  totalDebt?: number; // 단기차입금 + 장기차입금 + 사채 + 유동성장기부채 (합산값)
  debentures?: number; // 사채
  currentPortionOfLongTermDebt?: number; // 유동성장기부채
  currentLeaseLiabilities?: number; // 단기리스부채
  nonCurrentLeaseLiabilities?: number; // 장기리스부채
  nonControllingInterest?: number; // 비지배지분
  preferredStock?: number; // 우선주자본금

  // 현금흐름표
  operatingCashFlow?: number;
  investingCashFlow?: number;
  financingCashFlow?: number;
  capex?: number; // 유형자산의취득 (양수로 보관)
  depreciation?: number; // 유형자산 감가상각비 (단독)
  amortization?: number; // 무형자산 상각비 (단독)
  depreciationAmortization?: number; // D&A 통합값 (depreciation+amortization 또는 통합 라인)
  freeCashFlow?: number;

  // 메타
  reportDate: string; // 공시일
  fetchedAt: string; // 우리 시스템 가져온 시각
}

// 세그먼트 재무 (사업부문별)
export interface SegmentFinancial {
  companyId: UnifiedCompanyId;
  fiscalYear: number;
  fiscalPeriod: string;
  segmentName: string; // "Trading", "Terminal" 등
  revenue?: number;
  operatingIncome?: number;
  assets?: number;
  currency: string;
}

// 모든 데이터 소스가 구현해야 할 인터페이스
export interface DataSourceAdapter {
  readonly source: string; // "DART", "SEC" 등
  readonly country: string; // "KR", "US" 등

  // 회사 검색
  searchCompany(query: string): Promise<Company[]>;

  // 회사 상세
  getCompany(id: UnifiedCompanyId): Promise<Company | null>;

  // 재무제표 (여러 연도)
  getFinancials(
    id: UnifiedCompanyId,
    years: number[],
    options?: { reportType?: 'Consolidated' | 'Separate' },
  ): Promise<FinancialStatement[]>;

  // 세그먼트별 재무
  getSegments(
    id: UnifiedCompanyId,
    year: number,
  ): Promise<SegmentFinancial[]>;

  // 사업보고서 본문 (AI 분류용)
  getBusinessReport(id: UnifiedCompanyId, year: number): Promise<string>;
}
