import { loadCorpCodes } from "./corp-code";

// 모듈 단위 캐시 — 첫 호출 시 한 번만 로드
let _stockToCorpMap: Map<string, string> | null = null;
let _corpToStockMap: Map<string, string> | null = null;
// 동시 호출 race 방어: 같은 in-flight Promise 공유
let _loadPromise: Promise<void> | null = null;

async function ensureLoaded(): Promise<void> {
  if (_stockToCorpMap !== null && _corpToStockMap !== null) return;
  if (_loadPromise) return _loadPromise;

  _loadPromise = (async () => {
    const all = await loadCorpCodes();
    const s2c = new Map<string, string>();
    const c2s = new Map<string, string>();

    for (const c of all) {
      const corpCode = c.corp_code;
      const stockCode = c.stock_code?.trim() ?? "";
      if (corpCode && stockCode) {
        s2c.set(stockCode, corpCode);
        c2s.set(corpCode, stockCode);
      }
    }

    _stockToCorpMap = s2c;
    _corpToStockMap = c2s;
  })();

  return _loadPromise;
}

/**
 * 워치리스트/검색에서 쓰는 ID를 코드 부분만 추출하여 정규화.
 *   'KR-036460'        → '036460' (stock_code)
 *   'KR-CORP-00126380' → '00126380' (비상장 회사의 corp_code)
 *   '036460'           → '036460'
 *   '036460.KS'        → '036460'   (Yahoo 형식)
 *   'KR-036460.KS'     → '036460'
 *
 * 결과가 6자리면 stock_code, 8자리면 corp_code로 호출자가 판단.
 */
export function normalizeToStockCode(id: string): string {
  let s = id.trim();
  // 국가/거래소 prefix + (선택적) CORP- 모두 제거
  s = s.replace(/^(KR|KOSPI|KOSDAQ|KONEX)-(CORP-)?/i, "");
  // Yahoo Finance suffix 제거
  s = s.replace(/\.(KS|KQ)$/i, "");
  return s;
}

/**
 * stock_code → corp_code 변환. 매칭 실패 시 null.
 */
export async function stockToCorp(
  stockCodeOrId: string,
): Promise<string | null> {
  await ensureLoaded();
  const stockCode = normalizeToStockCode(stockCodeOrId);
  return _stockToCorpMap?.get(stockCode) ?? null;
}

/**
 * 여러 ID를 한 번에 stock_code → corp_code 변환.
 * 매칭 실패한 원본 ID는 failed로 분리.
 */
export async function stockToCorpBatch(
  stockCodeOrIds: string[],
): Promise<{ mapped: string[]; failed: string[] }> {
  await ensureLoaded();
  const mapped: string[] = [];
  const failed: string[] = [];

  for (const original of stockCodeOrIds) {
    const stockCode = normalizeToStockCode(original);
    const corp = _stockToCorpMap?.get(stockCode);
    if (corp) {
      mapped.push(corp);
    } else {
      failed.push(original);
    }
  }

  return { mapped, failed };
}

/**
 * corp_code → stock_code 변환 (역방향).
 * 비상장 회사는 stock_code가 없어 null.
 */
export async function corpToStock(corpCode: string): Promise<string | null> {
  await ensureLoaded();
  return _corpToStockMap?.get(corpCode) ?? null;
}
