import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getUserLeadStats } from "@/lib/db";

export const GET = async () => {
  const user = await getCurrentUser();
  const isAdmin = user?.role === "super_admin" || user?.role === "branch_admin";
  if (!user || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const branchId = user.currentBranch?.id ?? null;
  const stats = await getUserLeadStats(branchId);
  return NextResponse.json({ data: stats });
};
