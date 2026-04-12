import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getCallList,
  updateCallList,
  deleteCallList,
  getCallListItems,
  setActiveCallList
} from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export const GET = async (request: Request, { params }: Params) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { id } = await params;
  const callListId = Number(id);
  if (!Number.isFinite(callListId)) {
    return NextResponse.json({ error: "Invalid call list ID" }, { status: 400 });
  }

  const callList = await getCallList(callListId);
  if (!callList) {
    return NextResponse.json({ error: "Call list not found" }, { status: 404 });
  }

  // Staff can only access their own lists
  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin && callList.userId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const items = await getCallListItems(callListId);
  return NextResponse.json({ data: { ...callList, items } });
};

export const PUT = async (request: Request, { params }: Params) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { id } = await params;
  const callListId = Number(id);
  if (!Number.isFinite(callListId)) {
    return NextResponse.json({ error: "Invalid call list ID" }, { status: 400 });
  }

  const callList = await getCallList(callListId);
  if (!callList) {
    return NextResponse.json({ error: "Call list not found" }, { status: 404 });
  }

  // Staff can only modify their own lists
  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin && callList.userId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const payload = await request.json();
  const { name, setActive } = payload;

  if (setActive === true) {
    await setActiveCallList(callList.userId, callListId);
    const updated = await getCallList(callListId);
    return NextResponse.json({ data: updated });
  }

  if (name && typeof name === "string" && name.trim().length > 0) {
    const updated = await updateCallList(callListId, name.trim());
    return NextResponse.json({ data: updated });
  }

  return NextResponse.json({ error: "No valid update provided" }, { status: 400 });
};

export const DELETE = async (request: Request, { params }: Params) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { id } = await params;
  const callListId = Number(id);
  if (!Number.isFinite(callListId)) {
    return NextResponse.json({ error: "Invalid call list ID" }, { status: 400 });
  }

  const callList = await getCallList(callListId);
  if (!callList) {
    return NextResponse.json({ error: "Call list not found" }, { status: 404 });
  }

  // Staff can only delete their own lists
  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin && callList.userId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await deleteCallList(callListId);
  return NextResponse.json({ success: true });
};
