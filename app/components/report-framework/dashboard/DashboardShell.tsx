"use client";

import type { DashboardDefinition, PivotWidgetSpec } from "@/lib/report-framework/types";
import { FilterBar } from "./FilterBar";
import { WidgetHost } from "./WidgetHost";

function areasToTemplate(areas: string[][]): string {
  return areas.map((row) => `"${row.join(" ")}"`).join("\n");
}

export function DashboardShell({ definition }: { definition: DashboardDefinition }) {
  const template = areasToTemplate(definition.layout.areas);
  const slotNames = [...new Set(definition.layout.areas.flat())];

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
          Layout: {definition.layout.label}
        </p>
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
          {definition.title}
        </h1>
        {definition.description ? (
          <p className="max-w-3xl text-sm text-zinc-600 dark:text-zinc-300">
            {definition.description}
          </p>
        ) : null}
      </header>

      <FilterBar definition={definition} />

      <div
        className="grid gap-4"
        style={{
          gridTemplateAreas: template,
          gridTemplateColumns: `repeat(${definition.layout.areas[0]?.length ?? 1}, minmax(0, 1fr))`,
        }}
      >
        {slotNames.map((slot) => {
          const spec = definition.slots[slot] as PivotWidgetSpec | null | undefined;
          return (
            <section
              key={slot}
              style={{ gridArea: slot }}
              className={slot === "header" ? "min-h-0" : ""}
            >
              {spec ? (
                <WidgetHost spec={spec} />
              ) : slot === "header" ? null : (
                <div className="flex h-full min-h-[120px] items-center justify-center rounded-lg border border-dashed border-zinc-300 text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                  Empty slot: {slot}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
