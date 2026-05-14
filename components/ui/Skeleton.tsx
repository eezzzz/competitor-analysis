interface Props {
  className?: string;
  // 대기 중(아직 큐 차례 안 옴)은 색을 더 옅게 — 사용자에게 "곧 시작될 것" 신호
  muted?: boolean;
}

// 펄스 애니메이션이 있는 회색 박스. 표 셀/카드의 빈 자리용.
export function Skeleton({ className = "", muted = false }: Props) {
  const bg = muted ? "bg-border/40" : "bg-border/70";
  return (
    <span
      className={`inline-block rounded animate-pulse ${bg} ${className}`}
      aria-hidden="true"
    />
  );
}
