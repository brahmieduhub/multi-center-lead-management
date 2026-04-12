import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listBranches, getUserBranches } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Super admins get all branches, others get their accessible branches
    const branches = user.role === "super_admin" 
      ? await listBranches()
      : await getUserBranches(user.id);

    return NextResponse.json({ branches, currentBranch: user.currentBranch });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to fetch branches" },
      { status: 500 }
    );
  }
}
