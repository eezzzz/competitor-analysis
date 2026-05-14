import type { FinancialStatement, UnifiedCompanyId } from "../types";

export type ReportCode = "11011" | "11012" | "11013" | "11014";
export type FsDiv = "CFS" | "OFS";

interface DartRawItem {
  account_nm?: string;
  account_id?: string;
  sj_div?: "BS" | "IS" | "CIS" | "CF" | string;
  thstrm_amount?: string;
  frmtrm_amount?: string;
  bfefrmtrm_amount?: string;
}

export interface DartRawReport {
  status: string;
  message: string;
  list: DartRawItem[];
}

const ENDPOINT = "https://opendart.fss.or.kr/api/fnlttSinglAcntAll.json";

function getApiKey(): string {
  const key = process.env.DART_API_KEY;
  if (!key) {
    throw new Error(
      ".env.local에 DART_API_KEY를 설정해주세요. (https://opendart.fss.or.kr 에서 발급)",
    );
  }
  return key;
}

function parseAmount(s: string | undefined): number | undefined {
  if (s === undefined || s === null || s === "") return undefined;
  const cleaned = s.replace(/,/g, "").trim();
  if (cleaned === "-" || cleaned === "") return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export async function fetchDartFinancialReport(params: {
  corpCode: string;
  year: number;
  reportCode: ReportCode;
  fsDiv: FsDiv;
}): Promise<DartRawReport> {
  const url = new URL(ENDPOINT);
  url.searchParams.set("crtfc_key", getApiKey());
  url.searchParams.set("corp_code", params.corpCode);
  url.searchParams.set("bsns_year", String(params.year));
  url.searchParams.set("reprt_code", params.reportCode);
  url.searchParams.set("fs_div", params.fsDiv);

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(
      `DART fnlttSinglAcntAll API 실패: ${res.status} ${res.statusText}`,
    );
  }
  const data = (await res.json()) as DartRawReport;
  return data;
}

// 계정 매칭은 account_id(XBRL 표준 태그) 우선 — 회사별 한글 계정명 변형(예: "매출액" vs "영업수익", "영업활동현금흐름" vs "영업활동으로 인한 현금흐름")을 흡수
const normalizeName = (s: string | undefined) =>
  (s ?? "").replace(/\s+/g, "");

interface AccountMatcher {
  sjDivs: Array<DartRawItem["sj_div"]>;
  accountIds?: string[]; // XBRL 표준 태그 (우선)
  names?: string[]; // 한글 계정명 (공백 무시 비교) — 폴백
}

function findItem(
  list: DartRawItem[],
  matcher: AccountMatcher,
): DartRawItem | undefined {
  const ids = matcher.accountIds ?? [];
  const normNames = (matcher.names ?? []).map(normalizeName);

  // 1순위: account_id 정확 일치
  if (ids.length > 0) {
    const byId = list.find(
      (it) =>
        matcher.sjDivs.includes(it.sj_div) &&
        it.account_id !== undefined &&
        ids.includes(it.account_id),
    );
    if (byId) return byId;
  }

  // 2순위: account_nm 공백 정규화 비교
  if (normNames.length > 0) {
    return list.find(
      (it) =>
        matcher.sjDivs.includes(it.sj_div) &&
        normNames.includes(normalizeName(it.account_nm)),
    );
  }
  return undefined;
}

function getAmount(
  list: DartRawItem[],
  matcher: AccountMatcher,
): number | undefined {
  const item = findItem(list, matcher);
  return parseAmount(item?.thstrm_amount);
}

// === 매핑 테이블 (XBRL ID 1순위, 한글명 2순위) ===
const IS_OR_CIS = ["IS", "CIS"] as Array<DartRawItem["sj_div"]>;

const MAPPING = {
  // 손익계산서
  revenue: {
    sjDivs: IS_OR_CIS,
    accountIds: ["ifrs-full_Revenue"],
    names: ["매출액", "수익(매출액)", "영업수익"],
  },
  costOfSales: {
    sjDivs: IS_OR_CIS,
    accountIds: ["ifrs-full_CostOfSales"],
    names: ["매출원가"],
  },
  grossProfit: {
    sjDivs: IS_OR_CIS,
    accountIds: ["ifrs-full_GrossProfit"],
    names: ["매출총이익"],
  },
  sga: {
    sjDivs: IS_OR_CIS,
    accountIds: ["dart_TotalSellingGeneralAdministrativeExpenses"],
    names: ["판매비와관리비"],
  },
  operatingIncome: {
    sjDivs: IS_OR_CIS,
    accountIds: ["dart_OperatingIncomeLoss"],
    names: ["영업이익", "영업이익(손실)"],
  },
  netIncome: {
    sjDivs: IS_OR_CIS,
    accountIds: ["ifrs-full_ProfitLoss"],
    names: ["당기순이익", "당기순이익(손실)"],
  },

  // 재무상태표 - 합계
  totalAssets: {
    sjDivs: ["BS"] as const,
    accountIds: ["ifrs-full_Assets"],
    names: ["자산총계"],
  },
  totalLiabilities: {
    sjDivs: ["BS"] as const,
    accountIds: ["ifrs-full_Liabilities"],
    names: ["부채총계"],
  },
  totalEquity: {
    sjDivs: ["BS"] as const,
    accountIds: ["ifrs-full_Equity"],
    names: ["자본총계"],
  },
  cash: {
    sjDivs: ["BS"] as const,
    accountIds: ["ifrs-full_CashAndCashEquivalents"],
    names: ["현금및현금성자산", "현금 및 현금성자산"],
  },
  shortTermInvestments: {
    sjDivs: ["BS"] as const,
    accountIds: [
      "ifrs-full_OtherShorttermFinancialAssets",
      "dart_ShortTermFinancialInstruments",
      "ifrs-full_CurrentFinancialAssetsAtAmortisedCost",
      "ifrs-full_ShorttermDepositsNotClassifiedAsCashEquivalents",
    ],
    names: [
      "단기금융상품",
      "단기투자자산",
      "단기예금",
      "기타유동금융자산",
      "단기금융자산",
      "금융기관예치금",
    ],
  },

  // 차입금 (4개 컴포넌트, 합산 사용)
  shortTermBorrowings: {
    sjDivs: ["BS"] as const,
    accountIds: [
      "ifrs-full_ShorttermBorrowings",
      "ifrs-full_CurrentBorrowings",
      "ifrs-full_CurrentLoansReceivedAndCurrentPortionOfNoncurrentLoansReceived",
    ],
    names: ["단기차입금", "단기이자부차입금", "유동성단기차입금"],
  },
  longTermBorrowings: {
    sjDivs: ["BS"] as const,
    accountIds: [
      "ifrs-full_NoncurrentBorrowings",
      "ifrs-full_LongtermBorrowings",
      "ifrs-full_NoncurrentPortionOfNoncurrentLoansReceived",
      "dart_LongTermBorrowingsGross",
    ],
    names: ["장기차입금", "장기이자부차입금", "비유동차입금", "장기차입금(사채포함),총액"],
  },
  debentures: {
    sjDivs: ["BS"] as const,
    accountIds: [
      "ifrs-full_BondsIssued",
      "ifrs-full_NoncurrentPortionOfNoncurrentBondsIssued",
      "ifrs-full_DebtSecuritiesIssued",
    ],
    names: ["사채", "회사채"],
  },
  currentPortionOfLongTermDebt: {
    sjDivs: ["BS"] as const,
    accountIds: [
      "ifrs-full_CurrentPortionOfLongtermBorrowings",
      "ifrs-full_CurrentPortionOfNoncurrentLongtermBorrowings",
      "ifrs-full_CurrentBondsIssuedAndCurrentPortionOfNoncurrentBondsIssued",
    ],
    names: ["유동성장기부채", "유동성사채", "유동성장기차입금"],
  },

  // 차입금 fallback (specific 매칭이 하나도 없을 때만)
  broadCurrentFinancialLiabilities: {
    sjDivs: ["BS"] as const,
    accountIds: ["ifrs-full_OtherCurrentFinancialLiabilities"],
    names: ["유동금융부채", "유동 금융부채", "단기금융부채"],
  },
  broadNoncurrentFinancialLiabilities: {
    sjDivs: ["BS"] as const,
    accountIds: ["ifrs-full_OtherNoncurrentFinancialLiabilities"],
    names: ["비유동금융부채", "비유동 금융부채", "장기금융부채"],
  },

  // 리스부채
  currentLeaseLiabilities: {
    sjDivs: ["BS"] as const,
    accountIds: ["ifrs-full_CurrentLeaseLiabilities", "dart_CurrentLeaseLiabilities"],
    names: ["단기리스부채", "유동리스부채", "유동성리스부채", "유동 리스부채", "리스부채(유동)"],
  },
  nonCurrentLeaseLiabilities: {
    sjDivs: ["BS"] as const,
    accountIds: ["ifrs-full_NoncurrentLeaseLiabilities", "dart_NoncurrentLeaseLiabilities"],
    names: ["장기리스부채", "비유동리스부채", "비유동 리스부채", "리스부채(비유동)"],
  },
  // 분리 안 된 리스부채 (fallback)
  unifiedLeaseLiabilities: {
    sjDivs: ["BS"] as const,
    accountIds: [],
    names: ["리스부채"],
  },

  nonControllingInterest: {
    sjDivs: ["BS"] as const,
    accountIds: ["ifrs-full_NoncontrollingInterests"],
    names: ["비지배지분", "비지배주주지분"],
  },
  preferredStock: {
    sjDivs: ["BS"] as const,
    accountIds: ["ifrs-full_IssuedCapitalPreferenceShares"],
    names: ["우선주자본금", "우선주"],
  },

  // 현금흐름표
  operatingCashFlow: {
    sjDivs: ["CF"] as const,
    accountIds: ["ifrs-full_CashFlowsFromUsedInOperatingActivities"],
    names: ["영업활동현금흐름", "영업활동으로인한현금흐름"],
  },
  investingCashFlow: {
    sjDivs: ["CF"] as const,
    accountIds: ["ifrs-full_CashFlowsFromUsedInInvestingActivities"],
    names: ["투자활동현금흐름", "투자활동으로인한현금흐름"],
  },
  financingCashFlow: {
    sjDivs: ["CF"] as const,
    accountIds: ["ifrs-full_CashFlowsFromUsedInFinancingActivities"],
    names: ["재무활동현금흐름", "재무활동으로인한현금흐름"],
  },
  capex: {
    sjDivs: ["CF"] as const,
    accountIds: [
      "ifrs-full_PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities",
    ],
    names: ["유형자산의취득"],
  },
  // 감가상각비 (유형자산) — 단독
  depreciation: {
    sjDivs: ["CF", "IS", "CIS"] as const,
    accountIds: [
      "ifrs-full_DepreciationExpense",
      "ifrs-full_DepreciationPropertyPlantAndEquipment",
      "ifrs-full_Depreciation",
      "dart_DepreciationExpense",
      "ifrs-full_AdjustmentsForDepreciationExpense",
    ],
    names: [
      "감가상각비",
      "유형자산감가상각비",
      "유형자산 감가상각비",
      "감가상각",
    ],
  },
  // 무형자산 상각비 — 단독
  amortization: {
    sjDivs: ["CF", "IS", "CIS"] as const,
    accountIds: [
      "ifrs-full_AmortisationExpense",
      "ifrs-full_AmortisationIntangibleAssetsOtherThanGoodwill",
      "ifrs-full_Amortisation",
      "dart_AmortizationExpense",
      "ifrs-full_AdjustmentsForAmortisationExpense",
    ],
    names: [
      "무형자산상각비",
      "무형자산 상각비",
      "무형자산상각",
    ],
  },
  // D&A 통합 라인 (회사가 분리 안 한 경우)
  unifiedDepreciationAmortization: {
    sjDivs: ["CF", "IS", "CIS"] as const,
    accountIds: [],
    names: [
      "감가상각비및무형자산상각비",
      "감가상각비와상각비",
      "감가상각비및상각비",
      "감가상각비와상각비의조정",
      "감가상각비및무형자산상각",
      "감가상각비와무형자산상각비",
    ],
  },
} satisfies Record<string, AccountMatcher>;

interface FindResult {
  value: number;
  source: "xbrl" | "name";
  accountNm: string;
}

// 매칭된 항목과 함께 출처를 반환 (디버깅용)
function findWithSource(
  list: DartRawItem[],
  matcher: AccountMatcher,
): FindResult | undefined {
  const item = findItem(list, matcher);
  if (!item) return undefined;
  const value = parseAmount(item.thstrm_amount);
  if (value === undefined) return undefined;
  const isXbrl =
    item.account_id !== undefined &&
    (matcher.accountIds ?? []).includes(item.account_id);
  return {
    value,
    source: isXbrl ? "xbrl" : "name",
    accountNm: item.account_nm ?? "",
  };
}

function fmtTril(n: number): string {
  return `${(n / 1e12).toFixed(2)}조`;
}

function mapToFinancialStatement(
  report: DartRawReport,
  companyId: UnifiedCompanyId,
  year: number,
  fsDiv: FsDiv,
  debugWarnings: string[],
): FinancialStatement {
  const list = report.list ?? [];

  // DEBUG_DART_CF=true 일 때 CF 섹션 전체를 stderr로 dump (디버깅용)
  if (process.env.DEBUG_DART_CF === "true") {
    const cf = list.filter((i) => i.sj_div === "CF");
    console.error(
      `\n=== [DEBUG_DART_CF] ${companyId} ${year} ${fsDiv} CF (${cf.length} items) ===`,
    );
    for (const it of cf) {
      const v = parseAmount(it.thstrm_amount);
      const amt = v === undefined ? "-" : `${(v / 1e8).toFixed(0)}억`;
      console.error(
        `  ${amt.padStart(10)}  ${it.account_nm ?? ""}  [${it.account_id ?? ""}]`,
      );
    }
  }

  const pick = (key: keyof typeof MAPPING) =>
    findWithSource(list, MAPPING[key])?.value;

  // 손익계산서
  const revenue = pick("revenue");
  const costOfSales = pick("costOfSales");
  let grossProfit = pick("grossProfit");
  if (grossProfit === undefined && revenue !== undefined && costOfSales !== undefined) {
    grossProfit = revenue - costOfSales;
  }
  const sga = pick("sga");
  const operatingIncome = pick("operatingIncome");
  const netIncome = pick("netIncome");

  // 재무상태표 — 합계
  const totalAssets = pick("totalAssets");
  const totalLiabilities = pick("totalLiabilities");
  const totalEquity = pick("totalEquity");
  const cash = pick("cash");

  // 단기금융상품
  const stiResult = findWithSource(list, MAPPING.shortTermInvestments);
  const shortTermInvestments = stiResult?.value;

  // === 차입금 매핑 (specific 우선 → broad fallback) ===
  const stbResult = findWithSource(list, MAPPING.shortTermBorrowings);
  const ltbResult = findWithSource(list, MAPPING.longTermBorrowings);
  const debResult = findWithSource(list, MAPPING.debentures);
  const cpltdResult = findWithSource(list, MAPPING.currentPortionOfLongTermDebt);

  const shortTermBorrowings = stbResult?.value;
  const longTermBorrowings = ltbResult?.value;
  const debentures = debResult?.value;
  const currentPortionOfLongTermDebt = cpltdResult?.value;

  const specificParts: Array<{ label: string; r: FindResult | undefined }> = [
    { label: "단기차입금", r: stbResult },
    { label: "장기차입금", r: ltbResult },
    { label: "사채", r: debResult },
    { label: "유동성장기부채", r: cpltdResult },
  ];
  const specificMatched = specificParts.filter((p) => p.r !== undefined);
  const specificDebtSum = specificMatched.reduce((s, p) => s + (p.r?.value ?? 0), 0);

  let totalDebt: number | undefined;
  let debtSource: "specific" | "broad-fallback" | "missing" = "missing";

  if (specificMatched.length > 0) {
    totalDebt = specificDebtSum;
    debtSource = "specific";
    const breakdown = specificMatched
      .map((p) => `${p.label} ${fmtTril(p.r!.value)}(${p.r!.source})`)
      .join(" + ");
    debugWarnings.push(
      `[${year} BS] 차입금: ${breakdown} = ${fmtTril(specificDebtSum)}`,
    );
  } else {
    // Fallback to broad financial liabilities
    const broadCur = findWithSource(list, MAPPING.broadCurrentFinancialLiabilities);
    const broadNon = findWithSource(list, MAPPING.broadNoncurrentFinancialLiabilities);
    if (broadCur !== undefined || broadNon !== undefined) {
      totalDebt = (broadCur?.value ?? 0) + (broadNon?.value ?? 0);
      debtSource = "broad-fallback";
      const parts: string[] = [];
      if (broadCur) parts.push(`유동금융부채 ${fmtTril(broadCur.value)}(${broadCur.source})`);
      if (broadNon) parts.push(`비유동금융부채 ${fmtTril(broadNon.value)}(${broadNon.source})`);
      debugWarnings.push(
        `[${year} BS] 차입금 (broad fallback): ${parts.join(" + ")} = ${fmtTril(totalDebt)} (정확도 낮음 — 기타 금융부채 포함 가능)`,
      );
    } else {
      debugWarnings.push(`[${year} BS] 차입금 매핑 실패: 어떤 항목도 매칭 없음`);
    }
  }

  // === 리스부채 매핑 ===
  const curLeaseResult = findWithSource(list, MAPPING.currentLeaseLiabilities);
  const nonLeaseResult = findWithSource(list, MAPPING.nonCurrentLeaseLiabilities);
  let currentLeaseLiabilities = curLeaseResult?.value;
  let nonCurrentLeaseLiabilities = nonLeaseResult?.value;

  // 분리 안 된 "리스부채" — current/non이 모두 비어있을 때만 폴백
  if (currentLeaseLiabilities === undefined && nonCurrentLeaseLiabilities === undefined) {
    const unified = findWithSource(list, MAPPING.unifiedLeaseLiabilities);
    if (unified) {
      currentLeaseLiabilities = unified.value;
      debugWarnings.push(
        `[${year} BS] 리스부채: 분리 없는 단일 항목 ${fmtTril(unified.value)} → 유동에 귀속 (${unified.source})`,
      );
    }
  } else {
    const lp: string[] = [];
    if (curLeaseResult) lp.push(`유동 ${fmtTril(curLeaseResult.value)}(${curLeaseResult.source})`);
    if (nonLeaseResult) lp.push(`비유동 ${fmtTril(nonLeaseResult.value)}(${nonLeaseResult.source})`);
    debugWarnings.push(`[${year} BS] 리스부채: ${lp.join(" + ")}`);
  }

  // === 단기금융상품 ===
  if (stiResult) {
    debugWarnings.push(
      `[${year} BS] 단기금융상품: ${fmtTril(stiResult.value)} (${stiResult.source}, ${stiResult.accountNm})`,
    );
  } else {
    debugWarnings.push(`[${year} BS] 단기금융상품 누락 (있는 회사면 EV가 과대평가될 수 있음)`);
  }

  // === NCI ===
  const nciResult = findWithSource(list, MAPPING.nonControllingInterest);
  const nonControllingInterest = nciResult?.value;
  if (nciResult) {
    debugWarnings.push(
      `[${year} BS] 비지배지분: ${fmtTril(nciResult.value)} (${nciResult.source})`,
    );
  }

  const preferredStock = pick("preferredStock");

  // 현금흐름표
  const operatingCashFlow = pick("operatingCashFlow");
  const investingCashFlow = pick("investingCashFlow");
  const financingCashFlow = pick("financingCashFlow");
  const capexRaw = pick("capex");
  // CF상 유형자산의취득은 음수로 표기됨 → 양수로 변환
  const capex = capexRaw !== undefined ? Math.abs(capexRaw) : undefined;

  // === D&A 매핑: 다단계 ===
  // 1) depreciation + amortization 분리 매칭
  // 2) unified D&A 라인 (회사가 통합 표기)
  // 3) CF 키워드 폴백 (account_nm에 감가/상각/depreciation/amortization 포함하는 양수 라인 합산)
  // 4) 모두 실패 → 통합 "조정" 라인만 있는지 확인하고 warning
  const depResult = findWithSource(list, MAPPING.depreciation);
  const amoResult = findWithSource(list, MAPPING.amortization);
  const unifiedDaResult = findWithSource(list, MAPPING.unifiedDepreciationAmortization);

  const depreciation = depResult?.value;
  const amortization = amoResult?.value;

  let depreciationAmortization: number | undefined;
  let daSource: "split" | "unified" | "cf-keyword-fallback" | "missing" = "missing";

  if (depResult || amoResult) {
    depreciationAmortization = (depResult?.value ?? 0) + (amoResult?.value ?? 0);
    daSource = "split";
    const parts: string[] = [];
    if (depResult)
      parts.push(`감가상각비 ${fmtTril(depResult.value)}(${depResult.source}, ${depResult.accountNm})`);
    if (amoResult)
      parts.push(`무형자산상각비 ${fmtTril(amoResult.value)}(${amoResult.source}, ${amoResult.accountNm})`);
    debugWarnings.push(
      `[${year}] D&A 매핑 성공 (분리): ${parts.join(" + ")} = ${fmtTril(depreciationAmortization)}`,
    );
  } else if (unifiedDaResult) {
    depreciationAmortization = unifiedDaResult.value;
    daSource = "unified";
    debugWarnings.push(
      `[${year}] D&A 매핑 성공 (통합 라인): '${unifiedDaResult.accountNm}' ${fmtTril(unifiedDaResult.value)} (${unifiedDaResult.source})`,
    );
  } else {
    // CF 키워드 폴백
    const KEYWORD_RE = /감가|상각|depreciat|amorti[sz]/i;
    // 헤더성 라인은 제외
    const EXCLUDE_RE = /현금흐름표|현금흐름|영업활동|투자활동|재무활동|소계|합계/;
    // 무관한 "상각" 항목 제외: "상각후원가" 등
    const NOISE_RE = /상각후원가|잔존가치|상각후 원가/;

    const cfMatches = list.filter((it) => {
      if (it.sj_div !== "CF" && it.sj_div !== "IS" && it.sj_div !== "CIS") return false;
      const nm = it.account_nm ?? "";
      if (!KEYWORD_RE.test(nm)) return false;
      if (EXCLUDE_RE.test(nm)) return false;
      if (NOISE_RE.test(nm)) return false;
      const v = parseAmount(it.thstrm_amount);
      if (v === undefined || v <= 0) return false;
      return true;
    });

    if (cfMatches.length > 0) {
      const sum = cfMatches.reduce(
        (s, it) => s + (parseAmount(it.thstrm_amount) ?? 0),
        0,
      );
      depreciationAmortization = sum;
      daSource = "cf-keyword-fallback";
      const detail = cfMatches
        .map(
          (it) =>
            `'${it.account_nm}' ${fmtTril(parseAmount(it.thstrm_amount) ?? 0)}`,
        )
        .join(" + ");
      debugWarnings.push(
        `[${year}] D&A 폴백 매칭 (CF 키워드 탐색): ${detail} = ${fmtTril(sum)}`,
      );
    } else {
      // 마지막 진단: 통합 "조정" 한 줄만 있는 케이스
      const adjustmentLine = list.find(
        (it) =>
          it.sj_div === "CF" &&
          it.account_id === "ifrs-full_AdjustmentsForReconcileProfitLoss",
      );
      if (adjustmentLine) {
        const adjVal = parseAmount(adjustmentLine.thstrm_amount);
        debugWarnings.push(
          `[${year}] D&A 매핑 실패: 회사가 CF에 D&A를 별도 표기하지 않고 통합 '조정' 라인(${fmtTril(adjVal ?? 0)})으로만 보고. fnlttSinglAcntAll API의 한계 — 사업보고서 본문 또는 XBRL 직접 파싱 필요.`,
        );
      } else {
        debugWarnings.push(
          `[${year}] D&A 매핑 실패: 어떤 방식으로도 잡지 못함`,
        );
      }
    }
  }

  void debtSource; // 향후 외부 노출용
  void daSource;

  // 파생 지표
  const ebitda =
    operatingIncome !== undefined && depreciationAmortization !== undefined
      ? operatingIncome + depreciationAmortization
      : undefined;
  const freeCashFlow =
    operatingCashFlow !== undefined && capex !== undefined
      ? operatingCashFlow - capex
      : undefined;

  return {
    companyId,
    fiscalYear: year,
    fiscalPeriod: "FY",
    reportType: fsDiv === "CFS" ? "Consolidated" : "Separate",
    currency: "KRW",
    revenue,
    costOfSales,
    grossProfit,
    sga,
    operatingIncome,
    ebitda,
    netIncome,
    totalAssets,
    totalLiabilities,
    totalEquity,
    cash,
    shortTermInvestments,
    shortTermBorrowings,
    longTermBorrowings,
    totalDebt,
    debentures,
    currentPortionOfLongTermDebt,
    currentLeaseLiabilities,
    nonCurrentLeaseLiabilities,
    nonControllingInterest,
    preferredStock,
    operatingCashFlow,
    investingCashFlow,
    financingCashFlow,
    capex,
    depreciation,
    amortization,
    depreciationAmortization,
    freeCashFlow,
    reportDate: "",
    fetchedAt: new Date().toISOString(),
  };
}

function emptyStatement(
  companyId: UnifiedCompanyId,
  year: number,
  fsDiv: FsDiv,
): FinancialStatement {
  return {
    companyId,
    fiscalYear: year,
    fiscalPeriod: "FY",
    reportType: fsDiv === "CFS" ? "Consolidated" : "Separate",
    currency: "KRW",
    reportDate: "",
    fetchedAt: new Date().toISOString(),
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchDartFinancials5Years(
  corpCode: string,
  options: { fsDiv?: FsDiv; endYear?: number; companyId?: UnifiedCompanyId } = {},
): Promise<{ statements: FinancialStatement[]; warnings: string[] }> {
  const fsDiv = options.fsDiv ?? "CFS";
  const endYear = options.endYear ?? new Date().getFullYear() - 1;
  const companyId = options.companyId ?? `KR-CORP-${corpCode}`;
  const years = Array.from({ length: 5 }, (_, i) => endYear - 4 + i); // 오래된→최신

  const warnings: string[] = [];

  // 200ms stagger로 병렬 발사
  const promises = years.map(async (year, idx) => {
    await sleep(idx * 200);
    try {
      const report = await fetchDartFinancialReport({
        corpCode,
        year,
        reportCode: "11011",
        fsDiv,
      });
      if (report.status === "000") {
        return mapToFinancialStatement(report, companyId, year, fsDiv, warnings);
      }
      if (report.status === "013") {
        warnings.push(`${year}년 데이터 없음`);
        return emptyStatement(companyId, year, fsDiv);
      }
      warnings.push(
        `${year}년 조회 실패 (status=${report.status}): ${report.message}`,
      );
      return emptyStatement(companyId, year, fsDiv);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      warnings.push(`${year}년 네트워크 오류: ${msg}`);
      return emptyStatement(companyId, year, fsDiv);
    }
  });

  const statements = await Promise.all(promises);
  return { statements, warnings };
}
