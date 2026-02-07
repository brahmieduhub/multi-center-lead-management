import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createLead, getStorageMode, listLeads } from "@/lib/db";
import { normalizeLeadInput } from "@/lib/types";

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const leads =
    user.role === "admin" ? await listLeads() : await listLeads(user.id);
  return NextResponse.json({ data: leads, storage: getStorageMode() });
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const payload = await request.json();
  const { value, error } = normalizeLeadInput(payload);

  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const lead = await createLead({
    ...value,
    assignedUserId: user.role === "admin" ? value.assignedUserId ?? null : user.id
  });
  return NextResponse.json({ data: lead });
};
