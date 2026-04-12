import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { deleteAllLeads } from "@/lib/db";

type Payload = {
  deleteSchools?: boolean;
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  const isAdmin = user?.role === "super_admin" || user?.role === "branch_admin";
  if (!user || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let payload: Payload | null = null;
  try {
    payload = (await request.json()) as Payload;
  } catch {
    payload = null;
  }

  await deleteAllLeads({ deleteSchools: Boolean(payload?.deleteSchools) });
  return NextResponse.json({ ok: true });
};
