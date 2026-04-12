import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createLead } from "@/lib/db";
import { normalizeLeadInput } from "@/lib/types";

type Payload = {
  rows?: unknown[];
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Validate branch selection
  if (!user.currentBranch) {
    return NextResponse.json(
      { error: "Please select a branch before importing leads" },
      { status: 400 }
    );
  }

  const payload = (await request.json()) as Payload;
  if (!Array.isArray(payload.rows)) {
    return NextResponse.json({ error: "Rows array is required" }, { status: 400 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  const errors: { index: number; error: string }[] = [];
  let created = 0;

  for (let index = 0; index < payload.rows.length; index += 1) {
    const row = payload.rows[index];
    const { value, error } = normalizeLeadInput(row);
    if (error || !value) {
      errors.push({ index, error: error ?? "Invalid row" });
      continue;
    }

    await createLead({
      ...value,
      branchId: user.currentBranch.id,
      assignedUserId: isAdmin ? value.assignedUserId ?? null : user.id
    });
    created += 1;
  }

  return NextResponse.json({ created, errors });
};
