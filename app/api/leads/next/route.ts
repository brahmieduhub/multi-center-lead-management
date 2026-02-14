import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getNextLeadForUser } from "@/lib/db";

export const GET = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "staff") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const currentIdRaw = searchParams.get("currentId");
  const currentId = currentIdRaw ? Number(currentIdRaw) : NaN;
  if (!Number.isFinite(currentId)) {
    return NextResponse.json({ error: "Invalid currentId" }, { status: 400 });
  }

  const nextLead = await getNextLeadForUser(currentId, user.id);
  return NextResponse.json({ data: nextLead });
};
