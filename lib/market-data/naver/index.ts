import * as cheerio from "cheerio";
import iconv from "iconv-lite";
import { marketDataCache } from "../cache";
import type {
  HistoricalPrice,
  MarketDataAdapter,
  MarketSnapshot,
} from "../types";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function tickerFromId(companyId: string): string | null {
  // "KR-005930" → "005930"
  if (!companyId.startsWith("KR-")) return null;
  const rest = companyId.slice(3);
  if (rest.startsWith("CORP-")) return null; // 비상장 (상장 종목코드 없음)
  return rest;
}

function parseNumber(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const cleaned = s.replace(/[,\s]/g, "");
  if (!cleaned || cleaned === "-") return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`Naver fetch ${res.status}: ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());

  // 메인 페이지는 UTF-8이지만 일부 하위 페이지는 EUC-KR — 응답 헤더로 감지
  const ct = res.headers.get("content-type") ?? "";
  if (/euc-kr/i.test(ct)) {
    return iconv.decode(buf, "euc-kr");
  }
  return buf.toString("utf-8");
}

async function fetchSnapshot(
  companyId: string,
): Promise<MarketSnapshot | null> {
  const code = tickerFromId(companyId);
  if (!code) return null;

  try {
    const html = await fetchHtml(
      `https://finance.naver.com/item/main.naver?code=${code}`,
    );
    const $ = cheerio.load(html);

    const priceStr = $(".no_today .blind").first().text().trim();
    const currentPrice = parseNumber(priceStr);

    let sharesOutstanding: number | undefined;
    $("tr").each((_i, el) => {
      const text = $(el).text().replace(/\s+/g, " ").trim();
      const m = text.match(/상장주식수\s*([\d,]+)/);
      if (m && sharesOutstanding === undefined) {
        sharesOutstanding = parseNumber(m[1]);
      }
    });

    if (currentPrice === undefined || sharesOutstanding === undefined) {
      return null;
    }

    return {
      companyId,
      ticker: code,
      currentPrice,
      currency: "KRW",
      sharesOutstanding,
      marketCap: currentPrice * sharesOutstanding,
      fetchedAt: new Date().toISOString(),
      source: "Naver",
    };
  } catch (err) {
    console.error("[Naver] snapshot 실패:", err);
    return null;
  }
}

// Naver siseJson: ["YYYYMMDD", 시가, 고가, 저가, 종가, 거래량, 외국인소진율]
type SiseRow = [string, number, number, number, number, number, number];

function parseSiseJson(text: string): SiseRow[] {
  // 응답은 JS 배열 리터럴 형태 (공백/탭/줄바꿈 포함). JSON으로 파싱하려면 그대로 평가하면 됨.
  // 보안상 eval 피하고 JSON.parse(텍스트를 JSON처럼 정리한 뒤) 사용.
  // 데이터 행은 ["YYYYMMDD", ...] 형식이라 정규식으로 잘라낸다.
  const rows: SiseRow[] = [];
  const re = /\["(\d{8})",\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    rows.push([
      m[1],
      Number(m[2]),
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6]),
      Number(m[7]),
    ]);
  }
  return rows;
}

function toIsoMonthEnd(yyyymmdd: string): string {
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
}

async function fetchHistorical(
  companyId: string,
  years: number,
): Promise<HistoricalPrice[]> {
  const code = tickerFromId(companyId);
  if (!code) return [];

  const endDate = new Date();
  const startDate = new Date(endDate);
  startDate.setFullYear(endDate.getFullYear() - years);

  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;

  const url = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=${fmt(startDate)}&endTime=${fmt(endDate)}&timeframe=month`;

  try {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (!res.ok) throw new Error(`Naver siseJson ${res.status}`);
    const text = await res.text();
    const rows = parseSiseJson(text);
    return rows.map((r) => ({
      date: toIsoMonthEnd(r[0]),
      closePrice: r[4],
    }));
  } catch (err) {
    console.error("[Naver] historical 실패:", err);
    return [];
  }
}

export const naverAdapter: MarketDataAdapter = {
  source: "Naver",
  country: "KR",

  async getSnapshot(companyId: string): Promise<MarketSnapshot | null> {
    const cached = marketDataCache.getSnapshot(companyId);
    if (cached) return cached;
    const fresh = await fetchSnapshot(companyId);
    if (fresh) marketDataCache.setSnapshot(companyId, fresh);
    return fresh;
  },

  async getHistoricalPrices(
    companyId: string,
    years: number,
  ): Promise<HistoricalPrice[]> {
    const cacheKey = `${companyId}|${years}y`;
    const cached = marketDataCache.getHistorical(cacheKey);
    if (cached) return cached;
    const fresh = await fetchHistorical(companyId, years);
    if (fresh.length > 0) marketDataCache.setHistorical(cacheKey, fresh);
    return fresh;
  },
};
