import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getCallList,
  addCallListItems,
  clearCallListItems,
  markCallListItemDone
} from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export const POST = async (request: Request, { params }: Params) => {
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
  const { leadIds } = payload;

  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    return NextResponse.json({ error: "leadIds array is required" }, { status: 400 });
  }

  const items = await addCallListItems(callListId, leadIds);
  return NextResponse.json({ data: items });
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
  const { leadId, status } = payload;

  if (!leadId || status !== "done") {
    return NextResponse.json({ error: "leadId and status='done' required" }, { status: 400 });
  }

  const item = await markCallListItemDone(callListId, leadId);
  return NextResponse.json({ data: item });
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

  // Staff can only modify their own lists
  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin && callList.userId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await clearCallListItems(callListId);
  return NextResponse.json({ success: true });
};
