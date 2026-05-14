/**
 * 회사명 → 뉴스 헤드라인 매칭 토큰 매핑.
 * 정식 회사명(DART 표준) → 한국어 뉴스에서 자주 쓰이는 변형들.
 *
 * 토큰 중 하나라도 title에 포함되면 매칭으로 판정.
 *
 * 주의: 너무 짧거나 일반적인 토큰은 다른 회사 뉴스를 혼동시킴.
 * 예: '삼성' 단독 토큰은 삼성전자/삼성생명/삼성SDI 다 잡힘 → 피할 것.
 */
export const COMPANY_NAME_ALIASES: Record<string, string[]> = {
  // ===== LNG / 가스 / 에너지 (주력 도메인) =====
  한국가스공사: ["한국가스공사", "가스공사", "KOGAS", "코가스"],
  에스케이가스: ["에스케이가스", "SK가스", "SK 가스"],
  E1: ["E1", "이원"], // E1은 그 자체가 짧음
  에스케이이앤에스: ["에스케이이앤에스", "SK E&S", "SK이앤에스", "SK E＆S"],
  지에스이앤알: ["지에스이앤알", "GS E&R", "GS이앤알"],
  포스코인터내셔널: ["포스코인터내셔널", "포스코인터"],

  // ===== 정유 / 석유화학 =====
  "에쓰-오일": ["에쓰-오일", "에쓰오일", "S-Oil", "S오일"],
  에쓰오일: ["에쓰오일", "에쓰-오일", "S-Oil", "S오일"],
  에스케이이노베이션: ["에스케이이노베이션", "SK이노베이션", "SK이노"],
  지에스칼텍스: ["지에스칼텍스", "GS칼텍스"],
  에이치디현대오일뱅크: [
    "에이치디현대오일뱅크",
    "HD현대오일뱅크",
    "현대오일뱅크",
  ],
  롯데케미칼: ["롯데케미칼"],
  엘지화학: ["엘지화학", "LG화학"],
  한화솔루션: ["한화솔루션"],
  금호석유화학: ["금호석유화학", "금호석유"],
  대한유화: ["대한유화"],

  // ===== 전력 / 발전 =====
  한국전력공사: ["한국전력공사", "한국전력", "한전", "KEPCO"],
  한국수력원자력: ["한국수력원자력", "한수원"],

  // ===== 자주 보는 대기업 =====
  삼성전자: ["삼성전자"],
  에스케이하이닉스: ["에스케이하이닉스", "SK하이닉스"],
  엘지에너지솔루션: ["엘지에너지솔루션", "LG에너지솔루션", "LG엔솔"],
  에스케이텔레콤: ["에스케이텔레콤", "SKT", "SK텔레콤"],
  엘지전자: ["엘지전자", "LG전자"],
  현대자동차: ["현대자동차", "현대차"],
  기아: ["기아"],
  POSCO홀딩스: ["POSCO홀딩스", "포스코홀딩스", "포스코"],
  주식회사케이티: ["케이티", "KT"],
};

/**
 * 회사명에 대한 매칭 토큰 배열 반환.
 * 매핑된 토큰이 있으면 그것, 없으면 일반 규칙(heuristic) 적용.
 *
 * 일반 규칙:
 *   - "한국XXX" (4글자 이상) → "XXX"도 추가
 *   - "주식회사 XXX" / "(주)XXX" 형식은 본명도 추가
 *   - "에스케이XXX" → "SK XXX"
 *   - "엘지XXX" → "LG XXX"
 *   - "에이치디XXX" → "HD XXX"
 *
 * 최종적으로 2글자 미만 토큰은 제외 (노이즈 방지).
 */
export function getMatchTokens(companyName: string): string[] {
  // 1) 정확한 매핑이 있으면 그대로 사용
  const exact = COMPANY_NAME_ALIASES[companyName];
  if (exact) return exact;

  // 2) 일반 규칙
  const tokens: string[] = [companyName];

  // "한국XXX" → "XXX"도 추가 (단, 4글자 이상일 때만)
  if (companyName.startsWith("한국") && companyName.length >= 4) {
    tokens.push(companyName.slice(2));
  }

  // "주식회사 XXX" 또는 "(주)XXX" → "XXX"
  const stripped = companyName
    .replace(/^주식회사\s*/, "")
    .replace(/^\(주\)\s*/, "")
    .replace(/\s*주식회사$/, "")
    .replace(/\s*\(주\)$/, "");
  if (stripped !== companyName && stripped.length >= 2) {
    tokens.push(stripped);
  }

  // "에스케이XXX" → "SKXXX"
  if (companyName.startsWith("에스케이")) {
    tokens.push("SK" + companyName.slice(4));
  }

  // "엘지XXX" → "LGXXX"
  if (companyName.startsWith("엘지")) {
    tokens.push("LG" + companyName.slice(2));
  }

  // "에이치디XXX" → "HDXXX"
  if (companyName.startsWith("에이치디")) {
    tokens.push("HD" + companyName.slice(4));
  }

  // 중복 제거 + 2글자 미만 토큰 제외
  return [...new Set(tokens)].filter((t) => t.length >= 2);
}
