export interface PeerGroup {
  id: string; // "pg_{timestamp}_{random}" 또는 crypto.randomUUID
  name: string; // 사용자 입력 이름 (예: "LNG Midstream KR")
  companyIds: string[]; // 회사 ID 배열 (워치리스트와 동일 형식: "KR-036460")
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

// 키: PeerGroup.id
export type PeerGroupMap = Record<string, PeerGroup>;
