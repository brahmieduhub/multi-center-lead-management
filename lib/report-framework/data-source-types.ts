import type { FactRow } from "./types";

/** Optional hints when loading (e.g. which logical SQL dataset to query). */
export type LoadFactRowsContext = {
  /**
   * Logical key into `sql-postgres.tables`. Required when the map has more than one entry
   * unless the option sets `dataset` or only one table is configured.
   */
  dataset?: string;
};

/** How dashboard fact rows are loaded (server-side). */
export type DataSourceOption =
  | {
      type: "memory";
      rows?: FactRow[];
    }
  | {
      type: "sql-postgres";
      tables: Record<string, string>;
      dataset?: string;
    }
  | {
      type: "http";
      url: string;
      headers?: Record<string, string>;
      revalidateSeconds?: number;
    };
