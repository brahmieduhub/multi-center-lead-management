import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listBranches, getUserBranches, createBranch, setUserBranches } from "@/lib/db";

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

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Only super admins can create branches
  if (user.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, code } = body;

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json(
        { error: "Branch name is required" },
        { status: 400 }
      );
    }

    const branch = await createBranch(name.trim(), code?.trim());

    // Automatically give the creator access to this branch
    const currentBranches = await getUserBranches(user.id);
    await setUserBranches(user.id, [...currentBranches.map(b => b.id), branch.id]);

    return NextResponse.json({ branch }, { status: 201 });
  } catch (error: any) {
    // Handle unique constraint violations
    if (error?.message?.includes("unique") || error?.code === "23505") {
      return NextResponse.json(
        { error: "A branch with this name or code already exists" },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: error.message || "Failed to create branch" },
      { status: 500 }
    );
  }
}
