import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { deleteLead, getLead, updateLead } from "@/lib/db";
import { normalizeLeadInput } from "@/lib/types";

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

  return NextResponse.json({ data: lead });
};

export const PUT = async (request: Request, { params }: Params) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { id: idStr } = await params;
  const id = parseId(idStr);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const payload = await request.json();
  const { value, error } = normalizeLeadInput(payload);
  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const existing = await getLead(id);
  if (!existing) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";

  if (!isAdmin && existing.assignedUserId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const lead = await updateLead(id, {
    ...value,
    branchId: existing.branchId,
    assignedUserId: isAdmin ? value.assignedUserId ?? null : existing.assignedUserId
  });
  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  return NextResponse.json({ data: lead });
};

export const DELETE = async (_request: Request, { params }: Params) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";

  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: idStr } = await params;
  const id = parseId(idStr);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const deleted = await deleteLead(id);
  if (!deleted) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
};
