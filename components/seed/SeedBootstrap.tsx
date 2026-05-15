"use client";

import { useEffect } from "react";
import { loadSeedIfFirstVisit } from "@/lib/seed/seed-loader";

/**
 * 마운트 시 1회 시드 데이터를 localStorage에 import.
 * UI를 렌더하지 않음 — Provider 트리와 무관하게 단독 동작.
 */
export function SeedBootstrap() {
  useEffect(() => {
    loadSeedIfFirstVisit();
  }, []);
  return null;
}
