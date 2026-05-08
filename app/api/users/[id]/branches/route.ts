import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getAssignedUserBranches, setUserBranches } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

export const GET = async (request: Request, { params }: RouteParams) => {
  const currentUser = await getCurrentUser();
  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
  
  if (!currentUser || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const userId = parseInt(id, 10);
  if (isNaN(userId)) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  try {
    const branches = await getAssignedUserBranches(userId);
    return NextResponse.json({ data: branches });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to get user branches" },
      { status: 500 }
    );
  }
};

export const POST = async (request: Request, { params }: RouteParams) => {
  const currentUser = await getCurrentUser();
  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
  
  if (!currentUser || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const userId = parseInt(id, 10);
  if (isNaN(userId)) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  try {
    const payload = await request.json();
    const branchIds = payload.branchIds as number[];
    
    if (!Array.isArray(branchIds)) {
      return NextResponse.json(
        { error: "branchIds must be an array" },
        { status: 400 }
      );
    }

    await setUserBranches(userId, branchIds);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to update user branches" },
      { status: 500 }
    );
  }
};
