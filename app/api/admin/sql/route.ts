import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { runRawSql } from "@/lib/db";

const MAX_ROWS = 500;

const normalizeSql = (sql: string) => sql.trim().replace(/;$/, "");

const isSelectOnly = (sql: string) => {
  const trimmed = sql.trim().toLowerCase();
  return trimmed.startsWith("select") || trimmed.startsWith("with");
};

const isUpdate = (sql: string) => sql.trim().toLowerCase().startsWith("update");

const isDelete = (sql: string) => sql.trim().toLowerCase().startsWith("delete");

const hasLimit = (sql: string) => /\blimit\s+\d+/i.test(sql);

export const POST = async (req: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const sql = typeof body?.sql === "string" ? body.sql : "";
  if (!sql.trim()) {
    return NextResponse.json({ error: "SQL is required" }, { status: 400 });
  }

  let finalSql = normalizeSql(sql);
  if (!isSelectOnly(finalSql) && !isUpdate(finalSql) && !isDelete(finalSql)) {
    return NextResponse.json(
      { error: "Only SELECT, UPDATE, or DELETE queries are allowed" },
      { status: 400 }
    );
  }
  if (isSelectOnly(finalSql) && !hasLimit(finalSql)) {
    finalSql = `${finalSql} LIMIT ${MAX_ROWS}`;
  }

  try {
    const result = await runRawSql(finalSql);
    return NextResponse.json({ data: result });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Query failed" },
      { status: 400 }
    );
  }
};
