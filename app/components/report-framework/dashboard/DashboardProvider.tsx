"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { DashboardFilters, FactRow } from "@/lib/report-framework/types";

type DashboardContextValue = {
  filters: DashboardFilters;
  setFilter: (key: string, value: string | undefined) => void;
  clearFilters: () => void;
  rows: FactRow[];
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({
  rows,
  children,
}: {
  rows: FactRow[];
  children: ReactNode;
}) {
  const [filters, setFilters] = useState<DashboardFilters>({});

  const setFilter = useCallback((key: string, value: string | undefined) => {
    setFilters((prev) => {
      const next = { ...prev, [key]: value };
      if (value === undefined || value === "") delete next[key];
      return next;
    });
  }, []);

  const clearFilters = useCallback(() => setFilters({}), []);

  const value = useMemo(
    () => ({ filters, setFilter, clearFilters, rows }),
    [filters, setFilter, clearFilters, rows]
  );

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard(): DashboardContextValue {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error("useDashboard must be used within DashboardProvider");
  }
  return ctx;
}
