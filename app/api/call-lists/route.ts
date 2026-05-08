import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  createCallList,
  getUserBranches,
  getUserById,
  listCallLists,
  userHasAccessToBranch
} from "@/lib/db";

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";

  // Get all branches the user has access to
  const userBranches = await getUserBranches(user.id);
  const branchIds = userBranches.map(b => b.id);

  // If user has no branch access, return empty
  if (branchIds.length === 0) {
    return NextResponse.json({ data: [] });
  }

  // Staff must be able to see their own call lists across assigned branches,
  // because the staff UI does not expose branch switching.
  const currentBranchId = user.currentBranch?.id;
  const effectiveBranchIds =
    user.role === "staff"
      ? branchIds
      : currentBranchId && branchIds.includes(currentBranchId)
      ? [currentBranchId] // Show only current branch if selected
      : branchIds; // Otherwise show all accessible branches

  // Admin sees all lists in their branches, staff sees only their own
  const lists = await listCallLists(isAdmin ? undefined : user.id, effectiveBranchIds);
  return NextResponse.json({ data: lists });
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Get user's accessible branches
  const userBranches = await getUserBranches(user.id);
  const branchIds = (userBranches || []).map(b => b.id);

  // If user has no branch access, they can't create call lists
  if (branchIds.length === 0) {
    return NextResponse.json(
      { error: "You don't have access to any branches" },
      { status: 403 }
    );
  }

  // Determine which branch to use:
  // 1. Use currentBranch if set and user has access
  // 2. If only one accessible branch, use that automatically
  // 3. Otherwise require explicit branch selection
  let targetBranchId: number;
  const currentBranchId = user.currentBranch?.id;

  console.log('[call-lists POST] User:', user.id, 'Role:', user.role, 'CurrentBranch:', currentBranchId, 'AccessibleBranches:', branchIds);

  if (currentBranchId && branchIds.includes(currentBranchId)) {
    targetBranchId = currentBranchId;
    console.log('[call-lists POST] Using current branch:', targetBranchId);
  } else if (branchIds.length === 1) {
    targetBranchId = branchIds[0];
    console.log('[call-lists POST] Using single accessible branch:', targetBranchId);
  } else if (branchIds.length === 0) {
    console.log('[call-lists POST] No accessible branches');
    return NextResponse.json(
      { error: "You don't have access to any branches" },
      { status: 403 }
    );
  } else {
    console.log('[call-lists POST] Multiple branches, none selected. Branches:', branchIds, 'CurrentBranch:', currentBranchId);
    return NextResponse.json(
      { error: `Please select a branch before creating a call list. You have access to: ${branchIds.join(', ')}` },
      { status: 400 }
    );
  }

  const payload = await request.json();
  const { name, userId } = payload;

  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  const requestedUserId = userId != null ? Number(userId) : null;

  if (requestedUserId != null && !Number.isFinite(requestedUserId)) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  // Admin can create for a selected user; staff can only create for themselves.
  const targetUserId = isAdmin && requestedUserId ? requestedUserId : user.id;

  if (isAdmin && targetUserId !== user.id) {
    const targetUser = await getUserById(targetUserId);
    if (!targetUser) {
      return NextResponse.json({ error: "Target user not found" }, { status: 404 });
    }

    const targetHasAccess =
      targetUser.role === "super_admin" ||
      await userHasAccessToBranch(targetUserId, targetBranchId);

    if (!targetHasAccess) {
      return NextResponse.json(
        { error: "Target user does not have access to this branch" },
        { status: 403 }
      );
    }
  }

  try {
    const callList = await createCallList({
      name: name.trim(),
      userId: targetUserId,
      createdById: user.id,
      branchId: targetBranchId
    });
    return NextResponse.json({ data: callList }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create call list" },
      { status: 500 }
    );
  }
};
