import { NextResponse } from "next/server";
import { createPasswordHash, getCurrentUser } from "@/lib/auth";
import { getUserById, updateUser } from "@/lib/db";
import { normalizeUserInput } from "@/lib/types";

export const GET = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const record = await getUserById(user.id);
  if (!record) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  const { passwordHash, ...safeUser } = record;
  return NextResponse.json({ data: safeUser });
};

export const PUT = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const payload = await request.json();
  const { value, error } = normalizeUserInput(payload, false);
  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const passwordHash = value.password
    ? createPasswordHash(value.password)
    : null;

  try {
    const updated = await updateUser(user.id, {
      name: value.name,
      email: value.email,
      role: user.role,
      passwordHash
    });
    if (!updated) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    return NextResponse.json({ data: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update profile";
    return NextResponse.json({ error: message }, { status: 400 });
  }
};
