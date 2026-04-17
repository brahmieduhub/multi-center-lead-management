import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { addInteraction, getLead, listInteractions } from "@/lib/db";
import { normalizeInteractionInput } from "@/lib/types";

type Params = {
  params: Promise<{ id: string }>;
};

const parseId = (id: string) => {
  const parsed = Number.parseInt(id, 10);
  return Number.isNaN(parsed) ? null : parsed;
};

export const GET = async (_request: Request, { params }: Params) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { id: idStr } = await params;
  const id = parseId(idStr);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const lead = await getLead(id);
  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin && lead.assignedUserId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const interactions = await listInteractions(id);
  return NextResponse.json({ data: interactions });
};

export const POST = async (request: Request, { params }: Params) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { id: idStr } = await params;
  const id = parseId(idStr);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const lead = await getLead(id);
  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin && lead.assignedUserId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const payload = await request.json();
  const { value, error } = normalizeInteractionInput(payload);
  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const interaction = await addInteraction(id, value, user.id);
  return NextResponse.json({ data: interaction });
};
