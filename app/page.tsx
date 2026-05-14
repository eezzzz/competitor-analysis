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
    if (isHydrated && !selfCompany && !skipSetup) {
      router.replace("/setup");
    }
  }, [isHydrated, selfCompany, skipSetup, router]);

  if (!isHydrated) {
    return (
      <div className="flex items-center justify-center min-h-full text-text-secondary">
        로딩 중...
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-6 py-10">
      <h1 className="text-2xl font-bold mb-2">대시보드</h1>
      <p className="text-text-secondary mb-8">
        {selfCompany
          ? `${selfCompany.name} 기준으로 분석합니다.`
          : "자사가 등록되지 않았습니다. 상단의 [등록하기]를 눌러 자사를 지정하세요."}
      </p>

      <div className="p-8 rounded-lg bg-surface border border-border text-center text-text-secondary">
        대시보드 (워치리스트가 곧 여기 표시됩니다)
      </div>
    </div>
  );
}
