import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCallListItem, updateCallListItemStatus } from "@/lib/db";

export const GET = async (
  request: NextRequest,
  { params: paramsPromise }: { params: Promise<{ id: string; leadId: string }> }
) => {
  const params = await paramsPromise;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const callListId = Number(params.id);
  const leadId = Number(params.leadId);

  if (!Number.isFinite(callListId) || !Number.isFinite(leadId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const item = await getCallListItem(callListId, leadId);

  if (!item) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Optional: Add authorization check to ensure user has access to the call list

  return NextResponse.json({ data: item });
};

export const PUT = async (
  request: NextRequest,
  { params: paramsPromise }: { params: Promise<{ id: string; leadId: string }> }
) => {
  const params = await paramsPromise;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const callListId = Number(params.id);
  const leadId = Number(params.leadId);

  if (!Number.isFinite(callListId) || !Number.isFinite(leadId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const { status } = await request.json();

  if (status !== 'pending' && status !== 'done') {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const updatedItem = await updateCallListItemStatus(callListId, leadId, status);

  return NextResponse.json({ data: updatedItem });
};
