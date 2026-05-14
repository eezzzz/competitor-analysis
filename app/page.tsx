"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelfCompany } from "@/contexts/CompanyContext";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-full text-text-secondary">
          로딩 중...
        </div>
      }
    >
      <HomeInner />
    </Suspense>
  );
}

function HomeInner() {
  const router = useRouter();
  const search = useSearchParams();
  const { selfCompany, isHydrated } = useSelfCompany();
  const skipSetup = search.get("skipSetup") === "1";

  useEffect(() => {
    if (!isHydrated) return;
    if (!selfCompany) {
      if (!skipSetup) router.replace("/setup");
      return;
    }
    // 자사 등록되어 있으면 자사 회사 상세 페이지로
    router.replace(`/company/${selfCompany.id}`);
  }, [isHydrated, selfCompany, skipSetup, router]);

  // 리다이렉트 직전 깜빡임 방지 — 모든 경우 동일한 로딩 화면
  return (
    <div className="flex items-center justify-center min-h-full text-text-secondary">
      {!isHydrated
        ? "로딩 중..."
        : selfCompany
          ? "자사 페이지로 이동 중..."
          : skipSetup
            ? "자사가 등록되지 않았습니다."
            : "설정 페이지로 이동 중..."}
    </div>
  );
}
