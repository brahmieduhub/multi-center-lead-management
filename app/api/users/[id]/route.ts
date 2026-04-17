import { NextResponse } from "next/server";
import { createPasswordHash, getCurrentUser } from "@/lib/auth";
import { deleteUser, getUserById, getUserBranches, updateUser } from "@/lib/db";
import { normalizeUserInput } from "@/lib/types";

type Params = {
  params: Promise<{ id: string }>;
};

const parseId = (id: string) => {
  const parsed = Number.parseInt(id, 10);
  return Number.isNaN(parsed) ? null : parsed;
};

const canManageUser = async (currentUser: Awaited<ReturnType<typeof getCurrentUser>>, targetId: number) => {
  if (!currentUser) return false;
  if (currentUser.role === "super_admin") return true;
  if (currentUser.role !== "branch_admin") return false;
  // branch_admin can only manage users in their branch
  const branchId = currentUser.currentBranch?.id;
  if (!branchId) return false;
  const targetBranches = await getUserBranches(targetId);
  return targetBranches.some((b) => b.id === branchId);
};

export const GET = async (_request: Request, { params }: Params) => {
  const currentUser = await getCurrentUser();
  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";

  if (!currentUser || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: idStr } = await params;
  const id = parseId(idStr);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  if (!(await canManageUser(currentUser, id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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

  const { id: idStr } = await params;
  const id = parseId(idStr);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  if (!(await canManageUser(currentUser, id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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

  const { id: idStr } = await params;
  const id = parseId(idStr);
  if (!id) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  if (!(await canManageUser(currentUser, id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const deleted = await deleteUser(id);
  if (!deleted) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
};
