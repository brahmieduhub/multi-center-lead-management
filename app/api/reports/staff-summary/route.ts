import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStaffCallSummary } from "@/lib/db";

export const GET = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const assignedDate = searchParams.get("assignedDate") || undefined;
  const schoolId = searchParams.get("schoolId") ? Number(searchParams.get("schoolId")) : undefined;
  const userId = searchParams.get("userId") ? Number(searchParams.get("userId")) : undefined;
  const timeZone = searchParams.get("timeZone") || "Asia/Kolkata";

  const data = await getStaffCallSummary({ date, assignedDate, schoolId, userId, timeZone });
  return NextResponse.json({ data });
};
