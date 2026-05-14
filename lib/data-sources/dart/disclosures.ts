import { RequestQueue } from "@/lib/utils/request-queue";
import type { NotificationItem } from "@/types/notification";

// DART 공시 유형 코드 → 한글명 매핑
const PBLNTF_TY_NAMES: Record<string, string> = {
  A: "정기공시",
  B: "주요사항보고",
  C: "발행공시",
  D: "지분공시",
  E: "기타공시",
  F: "외부감사관련",
  G: "펀드공시",
  H: "자산유동화",
  I: "거래소공시",
  J: "공정위공시",
};

// 기본 알림 대상 유형 (LNG 전략 담당 관점)
export const DEFAULT_ALERT_TYPES: string[] = ["B", "D", "I"];

// 전체 임시공시 (정기보고서/펀드 제외)
export const ALL_NON_PERIODIC_TYPES: string[] = [
  "B",
  "C",
  "D",
  "E",
  "F",
  "I",
  "J",
];

// 모듈 단위 싱글톤 — DART 분당 호출 제한 대응
// (valuation client-fetch 큐와 다른 layer라 별도 인스턴스로 분리)
const dartQueue = new RequestQueue({ concurrency: 2, intervalMs: 300 });

export interface FetchDisclosuresInput {
  corpCode: string; // DART corp_code (8자리)
  daysBack?: number; // 며칠 전부터 (기본 7일)
  types?: string[]; // pblntf_ty 코드 배열 (기본 DEFAULT_ALERT_TYPES)
}

interface DartRawItem {
  rcept_no: string;
  rcept_dt: string;
  corp_code: string;
  corp_name: string;
  report_nm: string;
  flr_nm: string;
}

function fmtDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${dd}`;
}

function parseRceptDt(yyyymmdd: string): string {
  // "20260514" → "2026-05-14T00:00:00Z"
  if (yyyymmdd.length !== 8) return new Date().toISOString();
  const y = yyyymmdd.slice(0, 4);
  const m = yyyymmdd.slice(4, 6);
  const d = yyyymmdd.slice(6, 8);
  return `${y}-${m}-${d}T00:00:00Z`;
}

/**
 * 한 회사의 최근 임시공시 목록 fetch.
 * DART API는 type 필터를 한 번에 1개만 받음 → 여러 type은 병렬 호출 후 합치기.
 */
export async function fetchDisclosures(
  input: FetchDisclosuresInput,
): Promise<NotificationItem[]> {
  const apiKey = process.env.DART_API_KEY;
  if (!apiKey) {
    throw new Error("DART_API_KEY not set");
  }

  const daysBack = input.daysBack ?? 7;
  const types = input.types ?? DEFAULT_ALERT_TYPES;

  const end = new Date();
  const bgn = new Date();
  bgn.setDate(bgn.getDate() - daysBack);

  const bgn_de = fmtDate(bgn);
  const end_de = fmtDate(end);

  // 각 type별로 큐를 통해 병렬 호출 (큐가 동시성 제한)
  const promises = types.map((ty) =>
    dartQueue.enqueue(() =>
      fetchSingleType(apiKey, input.corpCode, bgn_de, end_de, ty),
    ),
  );

  const results = await Promise.all(promises);
  const flat = results.flat();

  // 중복 제거 (rcept_no 기준 — 한 공시가 여러 type에 잡힐 가능성은 낮지만 방어)
  const seen = new Set<string>();
  const dedup: NotificationItem[] = [];
  for (const item of flat) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    dedup.push(item);
  }

  // 최신순 정렬
  dedup.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  return dedup;
}

async function fetchSingleType(
  apiKey: string,
  corpCode: string,
  bgn_de: string,
  end_de: string,
  pblntf_ty: string,
): Promise<NotificationItem[]> {
  const url = new URL("https://opendart.fss.or.kr/api/list.json");
  url.searchParams.set("crtfc_key", apiKey);
  url.searchParams.set("corp_code", corpCode);
  url.searchParams.set("bgn_de", bgn_de);
  url.searchParams.set("end_de", end_de);
  url.searchParams.set("pblntf_ty", pblntf_ty);
  url.searchParams.set("page_count", "100");

  const res = await fetch(url.toString());
  if (!res.ok) {
    // eslint-disable-next-line no-console
    console.warn(
      `DART API error: ${res.status} for ${corpCode}/${pblntf_ty}`,
    );
    return [];
  }

  const data = await res.json();

  // 응답 코드 처리
  //   000: 정상
  //   013: 조회된 데이터 없음 (정상으로 취급)
  //   그 외: 오류 — 다른 type/회사 fetch 안 죽이려고 warn + 빈 배열 반환
  if (data.status === "013") return [];
  if (data.status !== "000") {
    // eslint-disable-next-line no-console
    console.warn(`DART API status ${data.status}: ${data.message}`);
    return [];
  }

  const list: DartRawItem[] = Array.isArray(data.list) ? data.list : [];

  return list.map(
    (item): NotificationItem => ({
      id: `dart_${item.rcept_no}`,
      source: "dart",
      companyId: item.corp_code,
      companyName: item.corp_name,
      title: item.report_nm,
      publishedAt: parseRceptDt(item.rcept_dt),
      url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${item.rcept_no}`,
      meta: {
        pblntfTy: pblntf_ty,
        pblntfTyName: PBLNTF_TY_NAMES[pblntf_ty] ?? "기타",
        submitter: item.flr_nm,
      },
    }),
  );
}

/**
 * 여러 회사의 공시를 한 번에 fetch (워치리스트 전체).
 * 회사별 실패는 console.warn + 빈 배열로 격리 — 한 회사 실패가 전체를 죽이지 않음.
 */
export async function fetchDisclosuresForCompanies(
  corpCodes: string[],
  options?: Omit<FetchDisclosuresInput, "corpCode">,
): Promise<NotificationItem[]> {
  const promises = corpCodes.map((code) =>
    fetchDisclosures({ corpCode: code, ...options }).catch((err) => {
      // eslint-disable-next-line no-console
      console.warn(`Failed to fetch disclosures for ${code}:`, err);
      return [] as NotificationItem[];
    }),
  );

  const results = await Promise.all(promises);
  return results
    .flat()
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
