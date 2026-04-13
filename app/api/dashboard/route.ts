import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDashboardStats } from "@/lib/db";

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const branchId = user.currentBranch?.id ?? null;
  const data = await getDashboardStats(branchId);
  return NextResponse.json(data);
};
