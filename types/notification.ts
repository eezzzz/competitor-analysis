export type NotificationSource = "dart" | "naver" | "google";

export interface NotificationItem {
  id: string; // source + 고유키 (DART는 rcept_no)
  source: NotificationSource;
  companyId: string; // DART corp_code (글로벌 뉴스는 매칭된 회사)
  companyName: string;
  title: string; // 공시 제목 또는 뉴스 헤드라인
  publishedAt: string; // ISO 8601
  url: string; // 원문 링크

  // 소스별 추가 메타
  meta?: {
    pblntfTy?: string; // DART 공시 유형 코드 (A~J)
    pblntfTyName?: string; // 한글 분류명 (예: "주요사항보고")
    submitter?: string; // DART flr_nm

    publisher?: string; // 뉴스 매체명
    snippet?: string; // 뉴스 요약
  };

  // 사용자 상태(readAt, markedAt 등)는 별도 read-state 모듈에서 관리하여
  // 책임 분리. NotificationItem은 원시 공시/뉴스 항목만 표현.
}
