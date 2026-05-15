"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Company } from "@/lib/data-sources/types";

export const SELF_COMPANY_KEY = "companyContext.selfCompany";

interface CompanyContextValue {
  selfCompany: Company | null;
  isHydrated: boolean;
  setSelfCompany: (company: Company | null) => void;
}

const CompanyContext = createContext<CompanyContextValue | undefined>(
  undefined,
);

function readFromStorage(): Company | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SELF_COMPANY_KEY);
    return raw ? (JSON.parse(raw) as Company) : null;
  } catch {
    return null;
  }
}

export function CompanyProvider({ children }: { children: ReactNode }) {
  const [selfCompany, setSelfCompanyState] = useState<Company | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setSelfCompanyState(readFromStorage());
    setIsHydrated(true);

    const onStorage = (e: StorageEvent) => {
      if (e.key === SELF_COMPANY_KEY) {
        setSelfCompanyState(e.newValue ? JSON.parse(e.newValue) : null);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setSelfCompany = useCallback((company: Company | null) => {
    if (typeof window !== "undefined") {
      if (company) {
        window.localStorage.setItem(SELF_COMPANY_KEY, JSON.stringify(company));
      } else {
        window.localStorage.removeItem(SELF_COMPANY_KEY);
      }
    }
    setSelfCompanyState(company);
  }, []);

  const value = useMemo<CompanyContextValue>(
    () => ({ selfCompany, isHydrated, setSelfCompany }),
    [selfCompany, isHydrated, setSelfCompany],
  );

  return (
    <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>
  );
}

export function useSelfCompany(): CompanyContextValue {
  const ctx = useContext(CompanyContext);
  if (!ctx) {
    throw new Error("useSelfCompany must be used inside <CompanyProvider>");
  }
  return ctx;
}
