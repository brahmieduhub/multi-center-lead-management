import type { EntityDefinition, FactRow } from "./types";

export const salesEntity: EntityDefinition = {
  id: "sales",
  label: "Sales",
  dimensions: [
    { key: "region", label: "Region", type: "string" },
    { key: "product", label: "Product", type: "string" },
    { key: "month", label: "Month", type: "month" },
    { key: "channel", label: "Channel", type: "string" },
  ],
  measures: [
    { key: "amount", label: "Amount" },
    { key: "units", label: "Units" },
  ],
};

export const salesRows: FactRow[] = [
  { region: "North", product: "Desk", month: "2025-01", channel: "Web", amount: 1200, units: 4 },
  { region: "North", product: "Chair", month: "2025-01", channel: "Partner", amount: 800, units: 10 },
  { region: "South", product: "Desk", month: "2025-01", channel: "Web", amount: 2100, units: 7 },
  { region: "South", product: "Chair", month: "2025-02", channel: "Web", amount: 950, units: 12 },
  { region: "North", product: "Desk", month: "2025-02", channel: "Web", amount: 1800, units: 6 },
  { region: "North", product: "Lamp", month: "2025-02", channel: "Partner", amount: 320, units: 16 },
  { region: "South", product: "Lamp", month: "2025-03", channel: "Web", amount: 410, units: 20 },
  { region: "South", product: "Desk", month: "2025-03", channel: "Partner", amount: 2400, units: 8 },
  { region: "North", product: "Chair", month: "2025-03", channel: "Web", amount: 1100, units: 14 },
  { region: "North", product: "Desk", month: "2025-03", channel: "Web", amount: 1600, units: 5 },
];
