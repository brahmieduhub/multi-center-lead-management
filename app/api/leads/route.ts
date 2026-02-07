import { NextResponse } from "next/server";
import { createLead, getStorageMode, listLeads } from "@/lib/db";
import { normalizeLeadInput } from "@/lib/types";

export const GET = async () => {
  const leads = await listLeads();
  return NextResponse.json({ data: leads, storage: getStorageMode() });
};

export const POST = async (request: Request) => {
  const payload = await request.json();
  const { value, error } = normalizeLeadInput(payload);

  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const lead = await createLead(value);
  return NextResponse.json({ data: lead });
};
