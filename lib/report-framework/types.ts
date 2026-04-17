/** Raw fact row for a dimension entity (e.g. sales line). */
export type FactRow = Record<string, string | number | boolean | null | undefined>;

/** Single-select filter value per dashboard dimension key. */
export type DashboardFilters = Record<string, string | undefined>;

export type AggregateOp = "sum" | "count";

export type MeasureSpec = {
  id: string;
  field: string;
  label: string;
  aggregate: AggregateOp;
};

export type PivotWidgetSpec = {
  type: "pivot-table" | "pivot-chart";
  id: string;
  title: string;
  /** Dimension keys available on the entity; filters apply only if key is in this list. */
  dimensions: string[];
  rowDimensions: string[];
  columnDimension?: string;
  measures: MeasureSpec[];
  /** pivot-chart only */
  chartType?: "bar" | "line";
  /** For charts: which measure to plot on the value axis when multiple measures exist. */
  primaryMeasureId?: string;
};

export type SlotId = string;

export type LayoutPreset = {
  id: string;
  label: string;
  /** CSS grid template areas; same row name = same row. */
  areas: string[][];
};

export type DashboardDefinition = {
  id: string;
  title: string;
  description?: string;
  /** Keys the dashboard can filter on (subset of entity dimensions). */
  filterDimensions: { key: string; label: string }[];
  layout: LayoutPreset;
  slots: Record<SlotId, PivotWidgetSpec | null>;
  /**
   * Logical dataset key for `sql-postgres` `tables` (see `loadFactRows` / env `REPORT_SQL_TABLES`).
   */
  sqlDataset?: string;
};

export type EntityDefinition = {
  id: string;
  label: string;
  dimensions: { key: string; label: string; type: "string" | "number" | "month" }[];
  measures: { key: string; label: string }[];
};
