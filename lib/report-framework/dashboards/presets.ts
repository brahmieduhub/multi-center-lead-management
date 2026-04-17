import type { DashboardDefinition } from "../types";

const layoutExecutive: DashboardDefinition["layout"] = {
  id: "executive-2x2",
  label: "Executive 2×2",
  areas: [
    ["header", "header"],
    ["kpi", "chart"],
    ["table", "table"],
  ],
};

const layoutAnalyst: DashboardDefinition["layout"] = {
  id: "analyst-side",
  label: "Analyst (chart + table)",
  areas: [["header", "header"], ["chart", "table"]],
};

export const dashboards: Record<string, DashboardDefinition> = {
  "sales-overview": {
    id: "sales-overview",
    title: "Sales overview",
    description: "Region and product pivots sharing dashboard filters.",
    sqlDataset: "sales",
    filterDimensions: [
      { key: "region", label: "Region" },
      { key: "month", label: "Month" },
      { key: "channel", label: "Channel" },
    ],
    layout: layoutExecutive,
    slots: {
      header: null,
      kpi: {
        type: "pivot-table",
        id: "kpi-units",
        title: "Units by region (inherits region/month/channel when applicable)",
        dimensions: ["region", "product", "month", "channel"],
        rowDimensions: ["region"],
        measures: [
          { id: "units", field: "units", label: "Units", aggregate: "sum" },
          { id: "amount", field: "amount", label: "Amount", aggregate: "sum" },
        ],
      },
      chart: {
        type: "pivot-chart",
        id: "amount-by-product",
        title: "Amount by product",
        dimensions: ["region", "product", "month"],
        rowDimensions: ["product"],
        chartType: "bar",
        primaryMeasureId: "amount",
        measures: [{ id: "amount", field: "amount", label: "Amount", aggregate: "sum" }],
      },
      table: {
        type: "pivot-table",
        id: "detail-pivot",
        title: "Amount × month columns (region & product rows)",
        dimensions: ["region", "product", "month", "channel"],
        rowDimensions: ["region", "product"],
        columnDimension: "month",
        measures: [{ id: "amount", field: "amount", label: "Amount", aggregate: "sum" }],
      },
    },
  },
  "sales-analyst": {
    id: "sales-analyst",
    title: "Sales analyst",
    description:
      "Chart does not include channel in its dimension set — channel filter is ignored there.",
    sqlDataset: "sales",
    filterDimensions: [
      { key: "region", label: "Region" },
      { key: "channel", label: "Channel" },
    ],
    layout: layoutAnalyst,
    slots: {
      header: null,
      chart: {
        type: "pivot-chart",
        id: "units-by-region",
        title: "Units by region (channel filter not applied — not in widget dimensions)",
        dimensions: ["region", "product", "month"],
        rowDimensions: ["region"],
        chartType: "line",
        primaryMeasureId: "units",
        measures: [{ id: "units", field: "units", label: "Units", aggregate: "sum" }],
      },
      table: {
        type: "pivot-table",
        id: "channel-aware",
        title: "Units by product (channel filter applies)",
        dimensions: ["region", "product", "channel", "month"],
        rowDimensions: ["product"],
        measures: [{ id: "units", field: "units", label: "Units", aggregate: "sum" }],
      },
    },
  },
};

export function getDashboard(slug: string): DashboardDefinition | undefined {
  return dashboards[slug];
}

export function listDashboards(): DashboardDefinition[] {
  return Object.values(dashboards);
}
