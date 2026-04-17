"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { FactRow, PivotWidgetSpec } from "@/lib/report-framework/types";
import { buildPivotCells } from "@/lib/report-framework/query-engine";

export function PivotChart({
  spec,
  rows,
  appliedFilterKeys,
}: {
  spec: PivotWidgetSpec;
  rows: FactRow[];
  appliedFilterKeys: string[];
}) {
  const measureId =
    spec.primaryMeasureId ?? spec.measures[0]?.id ?? "value";

  const chartData = useMemo(() => {
    const cells = buildPivotCells(
      rows,
      spec.rowDimensions,
      undefined,
      spec.measures
    );
    return cells.map((c) => ({
      name: c.rowLabel,
      value: c.values[measureId] ?? 0,
    }));
  }, [rows, spec.rowDimensions, spec.measures, measureId]);

  const ChartBody =
    spec.chartType === "line" ? (
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" className="stroke-zinc-200 dark:stroke-zinc-800" />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip />
        <Line type="monotone" dataKey="value" stroke="#6366f1" strokeWidth={2} dot />
      </LineChart>
    ) : (
      <BarChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" className="stroke-zinc-200 dark:stroke-zinc-800" />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip />
        <Bar dataKey="value" fill="#6366f1" radius={[4, 4, 0, 0]} />
      </BarChart>
    );

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
        {spec.title}
      </h3>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        {spec.chartType === "line" ? "Line" : "Bar"} ·{" "}
        {spec.measures.find((m) => m.id === measureId)?.label ?? measureId}
        {appliedFilterKeys.length > 0
          ? ` · Filters: ${appliedFilterKeys.join(", ")}`
          : " · No overlapping filters"}
      </p>
      <div className="mt-3 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {ChartBody}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
