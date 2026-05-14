// 원 단위 금액 → 한국식 단위 표기
// 1,234,567,890,000 → "1.23조"
export function formatKrw(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const neg = value < 0;
  const abs = Math.abs(value);
  let body: string;
  if (abs >= 1e12) body = `${(abs / 1e12).toFixed(2)}조`;
  else if (abs >= 1e8) body = `${(abs / 1e8).toFixed(2)}억`;
  else if (abs >= 1e4) body = `${(abs / 1e4).toFixed(0)}만`;
  else body = value.toLocaleString("ko-KR");
  return neg ? `-${body}` : body;
}

export function isWithin5Years(dateStr: string): boolean {
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 5);
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return false;
  return d >= cutoff;
}
