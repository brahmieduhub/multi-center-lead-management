import { NextResponse } from "next/server";
import { deleteLead, getLead, updateLead } from "@/lib/db";
import { normalizeLeadInput } from "@/lib/types";

type Params = {
  params: { id: string };
};

const parseId = (id: string) => {
  const parsed = Number.parseInt(id, 10);
  return Number.isNaN(parsed) ? null : parsed;
};

export const GET = async (_request: Request, { params }: Params) => {
  const id = parseId(params.id);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const lead = await getLead(id);
  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  return NextResponse.json({ data: lead });
};

export const PUT = async (request: Request, { params }: Params) => {
  const id = parseId(params.id);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const payload = await request.json();
  const { value, error } = normalizeLeadInput(payload);
  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const lead = await updateLead(id, value);
  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  return NextResponse.json({ data: lead });
};

export const DELETE = async (_request: Request, { params }: Params) => {
  const id = parseId(params.id);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const deleted = await deleteLead(id);
  if (!deleted) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
};
