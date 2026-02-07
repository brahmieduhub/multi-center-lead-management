import { NextResponse } from "next/server";
import { addInteraction, listInteractions } from "@/lib/db";
import { normalizeInteractionInput } from "@/lib/types";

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

  const interactions = await listInteractions(id);
  return NextResponse.json({ data: interactions });
};

export const POST = async (request: Request, { params }: Params) => {
  const id = parseId(params.id);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const payload = await request.json();
  const { value, error } = normalizeInteractionInput(payload);
  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const interaction = await addInteraction(id, value);
  return NextResponse.json({ data: interaction });
};
