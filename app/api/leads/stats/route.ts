import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getUserLeadStats } from "@/lib/db";

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const stats = await getUserLeadStats();
  return NextResponse.json({ data: stats });
};
