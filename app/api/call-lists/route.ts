import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createCallList, listCallLists } from "@/lib/db";

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";

  // Admin sees all lists, staff sees only their own
  const lists = await listCallLists(isAdmin ? undefined : user.id);
  return NextResponse.json({ data: lists });
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Validate branch selection
  if (!user.currentBranch) {
    return NextResponse.json(
      { error: "Please select a branch before creating a call list" },
      { status: 400 }
    );
  }

  const payload = await request.json();
  const { name, userId } = payload;

  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";

  // Admin can create for any user, staff can only create for themselves
  const targetUserId = isAdmin && userId ? userId : user.id;

  try {
    const callList = await createCallList({
      name: name.trim(),
      userId: targetUserId,
      createdById: user.id,
      branchId: user.currentBranch.id
    });
    return NextResponse.json({ data: callList });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create call list" },
      { status: 500 }
    );
  }
};
