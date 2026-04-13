import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createBranch, listBranches, getUserBranches } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const branches = user.role === "super_admin"
      ? await listBranches()
      : await getUserBranches(user.id);

    return NextResponse.json({ branches, currentBranch: user.currentBranch });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to fetch branches" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { name, code } = await request.json();
    if (!name?.trim()) {
      return NextResponse.json({ error: "Branch name is required" }, { status: 400 });
    }
    const branch = await createBranch({ name, code });
    return NextResponse.json({ data: branch });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to create branch" }, { status: 500 });
  }
}
