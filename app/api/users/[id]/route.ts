import { NextResponse } from "next/server";
import { createPasswordHash, getCurrentUser } from "@/lib/auth";
import { deleteUser, getUserById, updateUser } from "@/lib/db";
import { normalizeUserInput } from "@/lib/types";

type Params = {
  params: { id: string };
};

const parseId = (id: string) => {
  const parsed = Number.parseInt(id, 10);
  return Number.isNaN(parsed) ? null : parsed;
};

export const GET = async (_request: Request, { params }: Params) => {
  const currentUser = await getCurrentUser();
  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
  
  if (!currentUser || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = parseId(params.id);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const record = await getUserById(id);
  if (!record) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const { passwordHash, ...user } = record;
  return NextResponse.json({ data: user });
};

export const PUT = async (request: Request, { params }: Params) => {
  const currentUser = await getCurrentUser();
  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
  
  if (!currentUser || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = parseId(params.id);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const payload = await request.json();
  const { value, error } = normalizeUserInput(payload, false);
  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const passwordHash = value.password
    ? createPasswordHash(value.password)
    : null;

  const updated = await updateUser(id, {
    name: value.name,
    email: value.email,
    role: value.role ?? "staff",
    passwordHash
  });

  if (!updated) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ data: updated });
};

export const DELETE = async (_request: Request, { params }: Params) => {
  const currentUser = await getCurrentUser();
  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
  
  if (!currentUser || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = parseId(params.id);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const deleted = await deleteUser(id);
  if (!deleted) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
};
