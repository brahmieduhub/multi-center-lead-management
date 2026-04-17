"use client";

import { useMemo } from "react";
import type { DashboardDefinition } from "@/lib/report-framework/types";
import { useDashboard } from "./DashboardProvider";

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].filter(Boolean).sort();
}

export function FilterBar({ definition }: { definition: DashboardDefinition }) {
  const { rows, filters, setFilter, clearFilters } = useDashboard();

  const options = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const d of definition.filterDimensions) {
      const col = d.key;
      const vals = rows.map((r) => String(r[col] ?? "")).filter((v) => v !== "");
      out[col] = uniqueSorted(vals);
    }
    return out;
  }, [rows, definition.filterDimensions]);

  const activeCount = Object.values(filters).filter(Boolean).length;

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="min-w-[180px] flex-1">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Dashboard filters
        </p>
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          Widgets only apply filters whose keys exist in their dimension set.
        </p>
      </div>
      {definition.filterDimensions.map((d) => (
        <label key={d.key} className="flex min-w-[140px] flex-col gap-1 text-sm">
          <span className="text-zinc-600 dark:text-zinc-400">{d.label}</span>
          <select
            className="rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            value={filters[d.key] ?? ""}
            onChange={(e) =>
              setFilter(d.key, e.target.value === "" ? undefined : e.target.value)
            }
          >
            <option value="">All</option>
            {(options[d.key] ?? []).map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
      ))}
      <button
        type="button"
        onClick={clearFilters}
        disabled={activeCount === 0}
        className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-800 disabled:opacity-40 dark:border-zinc-600 dark:text-zinc-100"
      >
        Clear
      </button>
    </div>
  );
}
