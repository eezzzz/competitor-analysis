// 한국 통화 (KRW): 1조 이상 → "X.XX조", 1억~1조 → "X,XXX억", 1억 미만 → "X,XXX,XXX원"
// 그 외 통화: en-US 그룹화 + 통화 코드 표시
const TRILLION = 1e12;
const HUNDRED_MILLION = 1e8;

export function formatCurrency(
  value: number | undefined,
  currency = "KRW",
): string {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return "—";
  }
  const neg = value < 0;
  const abs = Math.abs(value);

  if (currency === "KRW") {
    let body: string;
    if (abs >= TRILLION) {
      body = `${(abs / TRILLION).toFixed(2)}조`;
    } else if (abs >= HUNDRED_MILLION) {
      body = `${Math.round(abs / HUNDRED_MILLION).toLocaleString("en-US")}억`;
    } else {
      body = `${Math.round(abs).toLocaleString("en-US")}원`;
    }
    return neg ? `-${body}` : body;
  }

  const sign = neg ? "-" : "";
  return `${sign}${abs.toLocaleString("en-US", { maximumFractionDigits: 0 })} ${currency}`;
}

export function formatPercent(value: number | undefined, digits = 1): string {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return "—";
  }
  return `${value.toFixed(digits)}%`;
}

export function yoyGrowth(
  current: number | undefined,
  previous: number | undefined,
): number | undefined {
  if (
    current === undefined ||
    previous === undefined ||
    previous === 0 ||
    !Number.isFinite(current) ||
    !Number.isFinite(previous)
  ) {
    return undefined;
  }
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function ratio(
  numerator: number | undefined,
  denominator: number | undefined,
): number | undefined {
  if (
    numerator === undefined ||
    denominator === undefined ||
    denominator === 0 ||
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator)
  ) {
    return undefined;
  }
  return (numerator / denominator) * 100;
}

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleString("ko-KR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}
