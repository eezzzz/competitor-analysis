import { promises as fs } from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";
import { XMLParser } from "fast-xml-parser";

export interface DartCorpCode {
  corp_code: string; // DART 고유 8자리 코드
  corp_name: string; // 한글 회사명
  corp_eng_name?: string; // 영문 회사명
  stock_code?: string; // 종목코드 (상장사만, 6자리)
  modify_date: string; // 마지막 수정일 (YYYYMMDD)
}

const ENDPOINT = "https://opendart.fss.or.kr/api/corpCode.xml";
const CACHE_DIR = path.join(process.cwd(), "data");
const CACHE_FILE = path.join(CACHE_DIR, "dart-corp-codes.json");
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30일

interface CacheFile {
  fetchedAt: string;
  codes: DartCorpCode[];
}

function getApiKey(): string {
  const key = process.env.DART_API_KEY;
  if (!key) {
    throw new Error(
      ".env.local에 DART_API_KEY를 설정해주세요. (https://opendart.fss.or.kr 에서 발급)",
    );
  }
  return key;
}

async function readCache(): Promise<CacheFile | null> {
  try {
    const raw = await fs.readFile(CACHE_FILE, "utf-8");
    return JSON.parse(raw) as CacheFile;
  } catch {
    return null;
  }
}

function isCacheFresh(cache: CacheFile): boolean {
  const age = Date.now() - new Date(cache.fetchedAt).getTime();
  return age < CACHE_TTL_MS;
}

async function writeCache(codes: DartCorpCode[]): Promise<void> {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  const payload: CacheFile = {
    fetchedAt: new Date().toISOString(),
    codes,
  };
  await fs.writeFile(CACHE_FILE, JSON.stringify(payload), "utf-8");
}

async function fetchAndParseCorpCodes(): Promise<DartCorpCode[]> {
  const apiKey = getApiKey();
  const url = `${ENDPOINT}?crtfc_key=${apiKey}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`DART corpCode API 실패: ${res.status} ${res.statusText}`);
  }

  const contentType = res.headers.get("content-type") ?? "";
  const buffer = Buffer.from(await res.arrayBuffer());

  // 응답이 zip이 아니라 XML(에러)일 수 있음
  if (contentType.includes("xml") || buffer.slice(0, 5).toString() === "<?xml") {
    const errorXml = buffer.toString("utf-8");
    throw new Error(`DART API 에러 응답: ${errorXml}`);
  }

  const zip = new AdmZip(buffer);
  const entry = zip.getEntry("CORPCODE.xml");
  if (!entry) {
    throw new Error("zip 내부에 CORPCODE.xml이 없습니다.");
  }
  const xml = entry.getData().toString("utf-8");

  const parser = new XMLParser({
    ignoreAttributes: true,
    parseTagValue: false, // 종목코드/회사코드는 무조건 문자열 유지
    trimValues: true,
  });
  const parsed = parser.parse(xml) as {
    result?: {
      list?: Array<{
        corp_code?: string;
        corp_name?: string;
        corp_eng_name?: string;
        stock_code?: string;
        modify_date?: string;
      }>;
    };
  };

  const rawList = parsed.result?.list ?? [];

  return rawList.map((row) => {
    const stockCode = row.stock_code?.trim();
    return {
      corp_code: (row.corp_code ?? "").trim(),
      corp_name: (row.corp_name ?? "").trim(),
      corp_eng_name: row.corp_eng_name?.trim() || undefined,
      stock_code: stockCode && stockCode.length > 0 ? stockCode : undefined,
      modify_date: (row.modify_date ?? "").trim(),
    };
  });
}

let inMemoryCache: DartCorpCode[] | null = null;

export async function loadCorpCodes(
  forceRefresh = false,
): Promise<DartCorpCode[]> {
  if (!forceRefresh && inMemoryCache) {
    return inMemoryCache;
  }

  if (!forceRefresh) {
    const cache = await readCache();
    if (cache && isCacheFresh(cache)) {
      inMemoryCache = cache.codes;
      return cache.codes;
    }
  }

  const codes = await fetchAndParseCorpCodes();
  await writeCache(codes);
  inMemoryCache = codes;
  return codes;
}
