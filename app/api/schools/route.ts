import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createSchool, listSchools, getUserBranches } from "@/lib/db";

export const GET = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const assignedTo = searchParams.get("assignedTo");
  const assignedUserId = assignedTo ? Number(assignedTo) : undefined;

  // Get all branches the user has access to
  const userBranches = await getUserBranches(user.id);
  const branchIds = userBranches.map(b => b.id);

  // If user has no branch access, return empty
  if (branchIds.length === 0) {
    return NextResponse.json({ data: [] });
  }

  // If current branch is set and user has access to it, filter by it too
  const currentBranchId = user.currentBranch?.id;
  const effectiveBranchIds = currentBranchId && branchIds.includes(currentBranchId)
    ? [currentBranchId] // Show only current branch if selected
    : branchIds; // Otherwise show all accessible branches

  const schools = await listSchools({ branchIds: effectiveBranchIds, assignedUserId });
  return NextResponse.json({ data: schools });
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  const isAdmin = user?.role === "super_admin" || user?.role === "branch_admin";
  
  if (!user || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Validate branch selection
  if (!user.currentBranch) {
    return NextResponse.json(
      { error: "Please select a branch before creating a school" },
      { status: 400 }
    );
  }

  const payload = await request.json();
  const name = typeof payload?.name === "string" ? payload.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const school = await createSchool(name, user.currentBranch.id);
  return NextResponse.json({ data: school });
};
