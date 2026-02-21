import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createCallList, listCallLists } from "@/lib/db";

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Admin sees all lists, staff sees only their own
  const lists = await listCallLists(user.role === "admin" ? undefined : user.id);
  return NextResponse.json({ data: lists });
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const payload = await request.json();
  const { name, userId } = payload;

  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  // Admin can create for any user, staff can only create for themselves
  const targetUserId = user.role === "admin" && userId ? userId : user.id;

  try {
    const callList = await createCallList({
      name: name.trim(),
      userId: targetUserId,
      createdById: user.id
    });
    return NextResponse.json({ data: callList });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create call list" },
      { status: 500 }
    );
  }
};
