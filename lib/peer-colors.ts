// Peer 비교용 톤다운 다색 팔레트 (최대 10개사)
export const PEER_COLORS = [
  "#5C7A5C", // 1: 디자인 시스템 accent (톤다운 초록)
  "#4A6FA5", // 2: 톤다운 파랑
  "#8B6F47", // 3: 따뜻한 갈색
  "#6B5B95", // 4: 보라톤
  "#88A47C", // 5: 밝은 초록
  "#B85C5C", // 6: 차분한 빨강
  "#5C8B8B", // 7: 틸
  "#9C7A47", // 8: 황토색
  "#6B6F8B", // 9: 회청색
  "#A66B5C", // 10: 적갈색
] as const;

export function colorForIndex(i: number): string {
  return PEER_COLORS[i % PEER_COLORS.length];
}
