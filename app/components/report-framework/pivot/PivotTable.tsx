"use client";

import { useMemo } from "react";
import type { FactRow, PivotWidgetSpec } from "@/lib/report-framework/types";
import { buildPivotCells, pivotTableMatrix } from "@/lib/report-framework/query-engine";

export function PivotTable({
  spec,
  rows,
  appliedFilterKeys,
}: {
  spec: PivotWidgetSpec;
  rows: FactRow[];
  appliedFilterKeys: string[];
}) {
  const cells = useMemo(
    () =>
      buildPivotCells(
        rows,
        spec.rowDimensions,
        spec.columnDimension,
        spec.measures
      ),
    [rows, spec.rowDimensions, spec.columnDimension, spec.measures]
  );

  const { rowLabels, colLabels, matrix } = useMemo(
    () => pivotTableMatrix(cells),
    [cells]
  );

  return (
    <div className="overflow-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          {spec.title}
        </h3>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Rows: {spec.rowDimensions.join(" · ")}
          {spec.columnDimension ? ` · Columns: ${spec.columnDimension}` : ""}
          {appliedFilterKeys.length > 0
            ? ` · Filters applied: ${appliedFilterKeys.join(", ")}`
            : " · No overlapping filters applied"}
        </p>
      </div>
      <table className="min-w-full border-collapse text-sm">
        <thead>
          <tr className="bg-zinc-50 text-left text-xs font-semibold uppercase text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
            <th className="sticky left-0 z-10 border-b border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
              {spec.rowDimensions.join(" / ")}
            </th>
            {colLabels.map((c) => (
              <th
                key={c}
                className="border-b border-zinc-200 px-3 py-2 dark:border-zinc-800"
              >
                {c === "__" ? "Value" : c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rowLabels.map((rl) => (
            <tr key={rl} className="odd:bg-white even:bg-zinc-50/80 dark:odd:bg-zinc-950 dark:even:bg-zinc-900/40">
              <td className="sticky left-0 border-b border-zinc-100 bg-inherit px-3 py-2 font-medium text-zinc-800 dark:border-zinc-800 dark:text-zinc-100">
                {rl}
              </td>
              {colLabels.map((cl) => (
                <td
                  key={`${rl}-${cl}`}
                  className="border-b border-zinc-100 px-3 py-2 tabular-nums text-zinc-700 dark:border-zinc-800 dark:text-zinc-200"
                >
                  {spec.measures.map((m) => (
                    <div key={m.id}>
                      <span className="text-xs text-zinc-500 dark:text-zinc-500">
                        {m.label}:{" "}
                      </span>
                      {formatNumber(matrix[rl]?.[cl]?.[m.id] ?? 0)}
                    </div>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatNumber(n: number): string {
  if (Number.isInteger(n)) return n.toLocaleString();
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}
