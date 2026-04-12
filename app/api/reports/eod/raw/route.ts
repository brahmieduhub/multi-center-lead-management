import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getEodInteractions } from "@/lib/db";

export const GET = async (req: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const date = url.searchParams.get("date");
  const schoolIdParam = url.searchParams.get("schoolId");
  const userIdParam = url.searchParams.get("userId");
  const timeZone = url.searchParams.get("timeZone") ?? "Asia/Kolkata";

  if (!date) {
    return NextResponse.json(
      { error: "Missing date query param" },
      { status: 400 }
    );
  }

  const schoolId = schoolIdParam ? Number(schoolIdParam) : null;
  const telecallerId = userIdParam ? Number(userIdParam) : null;

  const rows = await getEodInteractions({
    date,
    schoolId: Number.isNaN(schoolId) ? null : schoolId,
    userId: Number.isNaN(telecallerId) ? null : telecallerId,
    timeZone
  });

  return NextResponse.json({ data: rows });
};
