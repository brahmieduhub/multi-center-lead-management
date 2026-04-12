import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { bulkAssignLeads } from "@/lib/db";

type Payload = {
  leadIds?: number[];
  assignedUserId?: number;
  assignedDates?: string[];
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  const isAdmin = user?.role === "super_admin" || user?.role === "branch_admin";
  
  if (!user || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const payload = (await request.json()) as Payload;
  const leadIds = Array.isArray(payload.leadIds)
    ? payload.leadIds.filter((id) => Number.isFinite(id))
    : [];
  const assignedUserId =
    typeof payload.assignedUserId === "number" ? payload.assignedUserId : null;
  const assignedDates = Array.isArray(payload.assignedDates)
    ? payload.assignedDates.filter((d) => typeof d === "string" && d.length > 0)
    : [];

  if (!assignedUserId || leadIds.length === 0) {
    return NextResponse.json(
      { error: "assignedUserId and leadIds are required" },
      { status: 400 }
    );
  }

  await bulkAssignLeads(leadIds, assignedUserId, assignedDates);
  return NextResponse.json({ ok: true });
};
