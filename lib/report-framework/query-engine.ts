/**
 * In-memory pivot and filter helpers (safe on client or server).
 */
import type { DashboardFilters, FactRow, MeasureSpec } from "./types";

export type { DataSourceOption, LoadFactRowsContext } from "./data-source-types";

function matchesFilters(
  row: FactRow,
  filters: DashboardFilters,
  allowedKeys: Set<string>
): boolean {
  for (const [key, raw] of Object.entries(filters)) {
    if (!allowedKeys.has(key)) continue;
    if (raw === undefined || raw === "") continue;
    const cell = row[key];
    if (cell === null || cell === undefined) return false;
    if (String(cell) !== raw) return false;
  }
  return true;
}

export function filterRowsForWidget(
  rows: FactRow[],
  filters: DashboardFilters,
  widgetDimensionKeys: string[]
): FactRow[] {
  const allowed = new Set(widgetDimensionKeys);
  return rows.filter((r) => matchesFilters(r, filters, allowed));
}

function compositeKey(row: FactRow, dims: string[]): string {
  return dims.map((d) => String(row[d] ?? "")).join(" | ");
}

function aggregateValue(groupRows: FactRow[], measure: MeasureSpec): number {
  if (measure.aggregate === "count") return groupRows.length;
  let sum = 0;
  for (const r of groupRows) {
    const v = r[measure.field];
    sum += typeof v === "number" ? v : Number(v) || 0;
  }
  return sum;
}

export type PivotCell = {
  rowKey: string;
  rowLabel: string;
  colKey?: string;
  colLabel?: string;
  values: Record<string, number>;
};

export function buildPivotCells(
  rows: FactRow[],
  rowDimensions: string[],
  columnDimension: string | undefined,
  measures: MeasureSpec[]
): PivotCell[] {
  if (rowDimensions.length === 0) {
    const values: Record<string, number> = {};
    for (const m of measures) values[m.id] = aggregateValue(rows, m);
    return [{ rowKey: "__total__", rowLabel: "Total", values }];
  }

  if (!columnDimension) {
    const map = new Map<string, FactRow[]>();
    for (const r of rows) {
      const k = compositeKey(r, rowDimensions);
      const prev = map.get(k) ?? [];
      prev.push(r);
      map.set(k, prev);
    }
    const out: PivotCell[] = [];
    for (const [k, group] of map) {
      const label = rowDimensions.map((d) => String(group[0]?.[d] ?? "")).join(" · ");
      const values: Record<string, number> = {};
      for (const m of measures) values[m.id] = aggregateValue(group, m);
      out.push({ rowKey: k, rowLabel: label, values });
    }
    out.sort((a, b) => a.rowLabel.localeCompare(b.rowLabel));
    return out;
  }

  const rowMap = new Map<string, FactRow[]>();
  for (const r of rows) {
    const rk = compositeKey(r, rowDimensions);
    const prev = rowMap.get(rk) ?? [];
    prev.push(r);
    rowMap.set(rk, prev);
  }

  const out: PivotCell[] = [];
  for (const [rk, group] of rowMap) {
    const byCol = new Map<string, FactRow[]>();
    for (const r of group) {
      const ck = String(r[columnDimension] ?? "");
      const g = byCol.get(ck) ?? [];
      g.push(r);
      byCol.set(ck, g);
    }
    const rowLabel = rowDimensions.map((d) => String(group[0]?.[d] ?? "")).join(" · ");
    for (const [ck, colRows] of byCol) {
      const values: Record<string, number> = {};
      for (const m of measures) values[m.id] = aggregateValue(colRows, m);
      out.push({
        rowKey: rk,
        rowLabel,
        colKey: ck,
        colLabel: ck,
        values,
      });
    }
  }
  out.sort((a, b) =>
    a.rowLabel === b.rowLabel
      ? (a.colLabel ?? "").localeCompare(b.colLabel ?? "")
      : a.rowLabel.localeCompare(b.rowLabel)
  );
  return out;
}

export function pivotTableMatrix(cells: PivotCell[]): {
  rowLabels: string[];
  colLabels: string[];
  matrix: Record<string, Record<string, Record<string, number>>>;
} {
  const rowLabels = [...new Set(cells.map((c) => c.rowLabel))];
  const colLabels = [...new Set(cells.map((c) => c.colLabel).filter(Boolean) as string[])];
  const matrix: Record<string, Record<string, Record<string, number>>> = {};
  for (const c of cells) {
    if (!matrix[c.rowLabel]) matrix[c.rowLabel] = {};
    const col = c.colLabel ?? "__";
    matrix[c.rowLabel][col] = { ...c.values };
  }
  if (colLabels.length === 0) {
    colLabels.push("__");
  }
  return { rowLabels, colLabels, matrix };
}
