import { Loader2 } from "lucide-react";

interface Props {
  size?: number;
  className?: string;
}

// 회전하는 작은 스피너 (Lucide Loader2 + animate-spin)
export function LoadingDots({ size = 14, className = "" }: Props) {
  return (
    <Loader2
      size={size}
      className={`animate-spin text-text-secondary ${className}`}
    />
  );
}
