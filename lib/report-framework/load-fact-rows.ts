import "server-only";

import { getPool } from "../db";
import type { DataSourceOption, LoadFactRowsContext } from "./data-source-types";
import type { FactRow } from "./types";
import { leadFactRows, leadInteractionFactRows } from "./sample-leads-data";
import { salesRows } from "./sample-data";

const IDENT = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function quotePgIdent(name: string): string {
  if (!IDENT.test(name)) {
    throw new Error(
      `Invalid SQL identifier "${name}": use only letters, digits, underscore; must start with letter or underscore`
    );
  }
  return `"${name.replace(/"/g, '""')}"`;
}

function resolveSqlDataset(
  tables: Record<string, string>,
  optionDataset: string | undefined,
  contextDataset: string | undefined
): string {
  const keys = Object.keys(tables);
  if (keys.length === 0) {
    throw new Error("sql-postgres requires at least one entry in `tables`");
  }
  const chosen = contextDataset ?? optionDataset;
  if (chosen !== undefined && chosen !== "") {
    if (!(chosen in tables)) {
      throw new Error(`Unknown sql dataset "${chosen}". Available keys: ${keys.join(", ")}`);
    }
    return chosen;
  }
  if (keys.length === 1) return keys[0];
  throw new Error(
    `sql-postgres has multiple tables (${keys.join(", ")}); set dashboard sqlDataset or pass loadFactRows(..., { dataset })`
  );
}

async function loadFromPostgres(physicalTable: string): Promise<FactRow[]> {
  const pool = getPool();
  if (!pool) {
    throw new Error(
      "sql-postgres needs the app database URL: set POSTGRES_URL or DATABASE_URL (same connection as the rest of the app)."
    );
  }
  const ident = quotePgIdent(physicalTable);
  const res = await pool.query(`SELECT * FROM ${ident}`);
  return res.rows as FactRow[];
}

async function loadFromHttp(
  url: string,
  headers?: Record<string, string>,
  revalidateSeconds?: number
): Promise<FactRow[]> {
  const init: RequestInit & { next?: { revalidate: number } } = { headers };
  if (revalidateSeconds !== undefined) {
    init.next = { revalidate: revalidateSeconds };
  }
  const r = await fetch(url, init);
  if (!r.ok) {
    throw new Error(`http data source failed: ${r.status} ${r.statusText}`);
  }
  const data: unknown = await r.json();
  if (!Array.isArray(data)) {
    throw new Error("http data source expected a JSON array of fact rows");
  }
  return data as FactRow[];
}

export async function loadFactRows(
  option: DataSourceOption,
  context?: LoadFactRowsContext
): Promise<FactRow[]> {
  switch (option.type) {
    case "memory": {
      const logical = context?.dataset ?? "sales";
      if (logical === "leads") return leadFactRows;
      if (logical === "lead_interactions") return leadInteractionFactRows;
      return option.rows ?? salesRows;
    }
    case "sql-postgres": {
      const dataset = resolveSqlDataset(option.tables, option.dataset, context?.dataset);
      const physical = option.tables[dataset];
      return loadFromPostgres(physical);
    }
    case "http":
      return loadFromHttp(option.url, option.headers, option.revalidateSeconds);
    default: {
      const _exhaustive: never = option;
      throw new Error(`Unhandled data source: ${String(_exhaustive)}`);
    }
  }
}

function parseTablesFromEnv(): Record<string, string> {
  const raw = process.env.REPORT_SQL_TABLES?.trim();
  if (raw) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(
        'REPORT_SQL_TABLES must be JSON, e.g. {"sales":"sales_facts","returns":"return_lines"}'
      );
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new Error("REPORT_SQL_TABLES must be a JSON object: logicalName -> physicalTable");
    }
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v !== "string" || v === "") {
        throw new Error(`REPORT_SQL_TABLES: value for "${k}" must be a non-empty string`);
      }
      out[k] = v;
    }
    if (Object.keys(out).length === 0) {
      throw new Error("REPORT_SQL_TABLES must contain at least one mapping");
    }
    return out;
  }
  const legacy = process.env.REPORT_SQL_TABLE?.trim();
  if (legacy) {
    return { sales: legacy };
  }
  return { sales: "sales_facts" };
}

/**
 * Resolve {@link DataSourceOption} from environment.
 *
 * - `REPORT_DATA_SOURCE`: `memory` (default) | `sql-postgres` | `http`
 * - Postgres uses the same pool as the app (`POSTGRES_URL` / `DATABASE_URL` via `getPool()`).
 * - `REPORT_SQL_TABLES`: JSON logical name → physical table
 * - `REPORT_SQL_TABLE`: legacy single table when `REPORT_SQL_TABLES` unset
 * - `REPORT_DATA_URL` + `REPORT_DATA_REVALIDATE_SECONDS` for http source
 */
export function dataSourceFromEnv(): DataSourceOption {
  const kind = (process.env.REPORT_DATA_SOURCE ?? "memory").toLowerCase();

  if (kind === "sql-postgres" || kind === "postgres" || kind === "sql") {
    return {
      type: "sql-postgres",
      tables: parseTablesFromEnv(),
      dataset: process.env.REPORT_SQL_DEFAULT_DATASET?.trim() || undefined,
    };
  }

  if (kind === "http") {
    const url = process.env.REPORT_DATA_URL;
    if (!url) {
      throw new Error("REPORT_DATA_SOURCE=http requires REPORT_DATA_URL");
    }
    const revalidateRaw = process.env.REPORT_DATA_REVALIDATE_SECONDS;
    const revalidateSeconds = revalidateRaw === undefined ? undefined : Number(revalidateRaw);
    return {
      type: "http",
      url,
      revalidateSeconds: Number.isFinite(revalidateSeconds) ? revalidateSeconds : undefined,
    };
  }

  return { type: "memory" };
}
