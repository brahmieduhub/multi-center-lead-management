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

  /** Lead facts: branch_code, branch_name, school_name, status, month_created (YYYY-MM), lead_count */
  "leads-overview": {
    id: "leads-overview",
    title: "Leads — pipeline overview",
    description:
      "Lead volumes by branch, status, school, and creation month. Demo data when REPORT_DATA_SOURCE=memory. With sql-postgres, set REPORT_SQL_TABLES to include \"leads\": \"<view_name>\" where the view exposes columns branch_code, branch_name, school_name, status, month_created, lead_count (see sample-leads-data.ts).",
    sqlDataset: "leads",
    filterDimensions: [
      { key: "branch_code", label: "Branch" },
      { key: "status", label: "Status" },
      { key: "school_name", label: "School" },
      { key: "month_created", label: "Month (created)" },
    ],
    layout: layoutExecutive,
    slots: {
      header: null,
      kpi: {
        type: "pivot-table",
        id: "leads-by-branch",
        title: "Lead count by branch",
        dimensions: ["branch_code", "branch_name", "status", "school_name", "month_created"],
        rowDimensions: ["branch_code"],
        measures: [{ id: "lead_count", field: "lead_count", label: "Leads", aggregate: "sum" }],
      },
      chart: {
        type: "pivot-chart",
        id: "leads-by-status",
        title: "Leads by status",
        dimensions: ["branch_code", "status", "school_name", "month_created"],
        rowDimensions: ["status"],
        chartType: "bar",
        primaryMeasureId: "lead_count",
        measures: [{ id: "lead_count", field: "lead_count", label: "Leads", aggregate: "sum" }],
      },
      table: {
        type: "pivot-table",
        id: "leads-school-month",
        title: "Leads by school × month",
        dimensions: ["branch_code", "branch_name", "status", "school_name", "month_created"],
        rowDimensions: ["school_name"],
        columnDimension: "month_created",
        measures: [{ id: "lead_count", field: "lead_count", label: "Leads", aggregate: "sum" }],
      },
    },
  },

  "leads-acquisition-trends": {
    id: "leads-acquisition-trends",
    title: "Leads — acquisition trends",
    description:
      "Same leads fact grain as pipeline overview: trending by signup month and branch. Uses sqlDataset `leads`.",
    sqlDataset: "leads",
    filterDimensions: [
      { key: "branch_code", label: "Branch" },
      { key: "month_created", label: "Month" },
      { key: "status", label: "Status" },
    ],
    layout: layoutAnalyst,
    slots: {
      header: null,
      chart: {
        type: "pivot-chart",
        id: "leads-per-month",
        title: "Leads by signup month",
        dimensions: ["branch_code", "month_created", "status", "school_name"],
        rowDimensions: ["month_created"],
        chartType: "line",
        primaryMeasureId: "lead_count",
        measures: [{ id: "lead_count", field: "lead_count", label: "Leads", aggregate: "sum" }],
      },
      table: {
        type: "pivot-table",
        id: "month-by-branch",
        title: "Month × branch",
        dimensions: ["branch_code", "branch_name", "month_created", "status", "school_name"],
        rowDimensions: ["month_created"],
        columnDimension: "branch_code",
        measures: [{ id: "lead_count", field: "lead_count", label: "Leads", aggregate: "sum" }],
      },
    },
  },

  /** Interaction facts: branch_code, month_activity, interest_level, call_level, interaction_type, interaction_count */
  "lead-interactions-quality": {
    id: "lead-interactions-quality",
    title: "Interactions — outcomes",
    description:
      "Interaction-level facts aligned with lead_interactions + branch. Memory uses sample rows. Postgres: map \"lead_interactions\" in REPORT_SQL_TABLES to a view with branch_code, month_activity, interest_level, call_level, interaction_type, interaction_count.",
    sqlDataset: "lead_interactions",
    filterDimensions: [
      { key: "branch_code", label: "Branch" },
      { key: "month_activity", label: "Month" },
      { key: "interest_level", label: "Interest" },
      { key: "call_level", label: "Call level" },
    ],
    layout: layoutExecutive,
    slots: {
      header: null,
      kpi: {
        type: "pivot-table",
        id: "interactions-by-branch",
        title: "Interactions by branch",
        dimensions: ["branch_code", "month_activity", "interest_level", "call_level", "interaction_type"],
        rowDimensions: ["branch_code"],
        measures: [
          {
            id: "interaction_count",
            field: "interaction_count",
            label: "Interactions",
            aggregate: "sum",
          },
        ],
      },
      chart: {
        type: "pivot-chart",
        id: "interest-mix",
        title: "Interactions by interest level",
        dimensions: ["branch_code", "interest_level", "call_level", "month_activity"],
        rowDimensions: ["interest_level"],
        chartType: "bar",
        primaryMeasureId: "interaction_count",
        measures: [
          {
            id: "interaction_count",
            field: "interaction_count",
            label: "Interactions",
            aggregate: "sum",
          },
        ],
      },
      table: {
        type: "pivot-table",
        id: "call-level-by-month",
        title: "Call outcome × month",
        dimensions: ["branch_code", "month_activity", "interest_level", "call_level", "interaction_type"],
        rowDimensions: ["call_level"],
        columnDimension: "month_activity",
        measures: [
          {
            id: "interaction_count",
            field: "interaction_count",
            label: "Interactions",
            aggregate: "sum",
          },
        ],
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
