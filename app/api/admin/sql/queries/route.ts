import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { deleteSavedQuery, listSavedQueries, saveSavedQuery } from "@/lib/db";

const isSelectOnly = (sql: string) => {
  const trimmed = sql.trim().toLowerCase();
  return trimmed.startsWith("select") || trimmed.startsWith("with");
};

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const queries = await listSavedQueries();
  return NextResponse.json({ data: queries });
};

export const POST = async (req: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const sql = typeof body?.sql === "string" ? body.sql.trim() : "";
  if (!name || !sql) {
    return NextResponse.json(
      { error: "Name and SQL are required" },
      { status: 400 }
    );
  }
  if (!isSelectOnly(sql)) {
    return NextResponse.json(
      { error: "Only SELECT queries can be saved" },
      { status: 400 }
    );
  }

  const saved = await saveSavedQuery(name, sql);
  return NextResponse.json({ data: saved });
};

export const DELETE = async (req: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const idParam = url.searchParams.get("id");
  const id = idParam ? Number(idParam) : NaN;
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const removed = await deleteSavedQuery(id);
  if (!removed) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
};
