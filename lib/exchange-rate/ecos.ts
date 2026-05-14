// 한국은행 ECOS 매매기준율 API
// 통계표: 731Y001 (주요국 통화의 대원화 환율)
// ITEM_CODE 매핑 (ECOS 공식 코드):
//   USD = 0000001 (원/미국달러)
//   JPY = 0000002 (원/일본엔 100엔)  ← 100엔당이므로 /100 변환
//   EUR = 0000003 (원/유로)
//   GBP = 0000012 (원/영국파운드)
//   AUD = 0000027 (원/호주달러)
//   CNY = 0000053 (원/중국위안)

const STAT_CODE = "731Y001";
const ITEM_CODE_BY_CURRENCY: Record<string, string> = {
  USD: "0000001",
  JPY: "0000002",
  EUR: "0000003",
  GBP: "0000012",
  AUD: "0000027",
  CNY: "0000053",
};

const JPY_DIVISOR_CURRENCIES = new Set(["JPY"]); // 100엔당 → 1엔당으로 환산

function getApiKey(): string {
  const key = process.env.ECOS_API_KEY;
  if (!key) {
    throw new Error(
      ".env.local에 ECOS_API_KEY를 설정해주세요. (https://ecos.bok.or.kr 에서 발급)",
    );
  }
  return key;
}

function getItemCode(currency: string): string {
  const code = ITEM_CODE_BY_CURRENCY[currency.toUpperCase()];
  if (!code) {
    throw new Error(`지원하지 않는 통화: ${currency}`);
  }
  return code;
}

function toYYYYMMDD(date: string): string {
  // "2024-12-31" → "20241231"
  return date.replace(/-/g, "");
}

function fromYYYYMMDD(s: string): string {
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

interface EcosRow {
  TIME: string;
  DATA_VALUE: string;
}

interface EcosResponse {
  StatisticSearch?: {
    list_total_count: number;
    row: EcosRow[];
  };
  RESULT?: { CODE: string; MESSAGE: string };
}

async function fetchEcosRange(
  currency: string,
  startYYYYMMDD: string,
  endYYYYMMDD: string,
  rows = 1000,
): Promise<EcosRow[]> {
  const itemCode = getItemCode(currency);
  const url = `https://ecos.bok.or.kr/api/StatisticSearch/${getApiKey()}/json/kr/1/${rows}/${STAT_CODE}/D/${startYYYYMMDD}/${endYYYYMMDD}/${itemCode}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ECOS API ${res.status}`);
  const data = (await res.json()) as EcosResponse;
  if (data.RESULT && data.RESULT.CODE !== "INFO-000") {
    throw new Error(`ECOS 에러: ${data.RESULT.MESSAGE} (${data.RESULT.CODE})`);
  }
  return data.StatisticSearch?.row ?? [];
}

function adjustValue(currency: string, raw: string): number {
  const v = Number(raw);
  if (!Number.isFinite(v)) return NaN;
  return JPY_DIVISOR_CURRENCIES.has(currency.toUpperCase()) ? v / 100 : v;
}

// === 캐시 ===
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 1일

interface RateCacheEntry {
  expiresAt: number;
  rate: number;
}
const rateCache = new Map<string, RateCacheEntry>();

interface MonthlyCacheEntry {
  expiresAt: number;
  data: { date: string; rate: number }[];
}
const monthlyCache = new Map<string, MonthlyCacheEntry>();

// === Public API ===

/**
 * 특정 날짜의 환율을 반환. 주말/공휴일은 직전 영업일 환율로 대체.
 * @param currency "USD" | "JPY" | "EUR" | "GBP" | "AUD" | "CNY"
 * @param date "YYYY-MM-DD"
 * @returns 1단위 외화 = N원
 */
export async function getExchangeRate(
  currency: string,
  date: string,
): Promise<number> {
  const cacheKey = `${currency}|${date}`;
  const cached = rateCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.rate;

  // 직전 10일 범위로 조회 → 그중 가장 최근 영업일 값 사용
  const end = new Date(date);
  const start = new Date(end);
  start.setDate(end.getDate() - 10);

  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;

  const rows = await fetchEcosRange(currency, fmt(start), fmt(end));
  if (rows.length === 0) {
    throw new Error(`${currency} ${date} 환율 데이터 없음`);
  }
  // 가장 최근 영업일 값 (TIME 내림차순 정렬)
  const sorted = rows.slice().sort((a, b) => b.TIME.localeCompare(a.TIME));
  const rate = adjustValue(currency, sorted[0].DATA_VALUE);

  rateCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, rate });
  return rate;
}

/**
 * N년치 월말 환율 (시계열용). 월말이 휴장일이면 그달의 마지막 영업일 환율 사용.
 */
export async function getMonthlyExchangeRates(
  currency: string,
  years: number,
): Promise<{ date: string; rate: number }[]> {
  const cacheKey = `${currency}|monthly|${years}y`;
  const cached = monthlyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const end = new Date();
  const start = new Date(end);
  start.setFullYear(end.getFullYear() - years);

  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;

  // 영업일 데이터 일괄 수집 (최대 10000행)
  const rows = await fetchEcosRange(currency, fmt(start), fmt(end), 10000);

  // 월별로 그룹화 → 각 그룹의 마지막 영업일 값을 그달 종가로 사용
  const byMonth = new Map<string, EcosRow>();
  for (const r of rows) {
    const monthKey = r.TIME.slice(0, 6); // YYYYMM
    const existing = byMonth.get(monthKey);
    if (!existing || r.TIME > existing.TIME) {
      byMonth.set(monthKey, r);
    }
  }

  const data = Array.from(byMonth.values())
    .sort((a, b) => a.TIME.localeCompare(b.TIME))
    .map((r) => ({
      date: fromYYYYMMDD(r.TIME),
      rate: adjustValue(currency, r.DATA_VALUE),
    }));

  monthlyCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data,
  });
  return data;
}
