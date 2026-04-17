"use client";

import { useMemo } from "react";
import type { DashboardFilters, PivotWidgetSpec } from "@/lib/report-framework/types";
import { filterRowsForWidget } from "@/lib/report-framework/query-engine";
import { useDashboard } from "./DashboardProvider";
import { PivotTable } from "../pivot/PivotTable";
import { PivotChart } from "../pivot/PivotChart";

function appliedFilterKeys(
  filters: DashboardFilters,
  widgetDims: string[]
): string[] {
  const set = new Set(widgetDims);
  return Object.entries(filters)
    .filter(([k, v]) => set.has(k) && v !== undefined && v !== "")
    .map(([k]) => k);
}

export function WidgetHost({ spec }: { spec: PivotWidgetSpec }) {
  const { rows, filters } = useDashboard();

  const scopedRows = useMemo(
    () => filterRowsForWidget(rows, filters, spec.dimensions),
    [rows, filters, spec.dimensions]
  );

  const keys = useMemo(
    () => appliedFilterKeys(filters, spec.dimensions),
    [filters, spec.dimensions]
  );

  if (spec.type === "pivot-chart") {
    return <PivotChart spec={spec} rows={scopedRows} appliedFilterKeys={keys} />;
  }
  return <PivotTable spec={spec} rows={scopedRows} appliedFilterKeys={keys} />;
}
