import { NextResponse } from "next/server";
import { createPasswordHash, getCurrentUser } from "@/lib/auth";
import { addUserToBranch, countUsers, createUser, listUsers } from "@/lib/db";
import { normalizeUserInput } from "@/lib/types";

export const GET = async (request: Request) => {
  const user = await getCurrentUser();
  const isAdmin = user?.role === "super_admin" || user?.role === "branch_admin";

  if (!user || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name") ?? undefined;
  const role = (searchParams.get("role") as "super_admin" | "branch_admin" | "staff" | null) ?? undefined;
  const createdFrom = searchParams.get("createdFrom") ?? undefined;
  const createdTo = searchParams.get("createdTo") ?? undefined;

  // super_admin with no branch selected sees all users; everyone else sees their branch only
  const branchId =
    user.role === "super_admin" && !user.currentBranch
      ? undefined
      : user.currentBranch?.id;

  const users = await listUsers({ name, role, createdFrom, createdTo, branchId });
  return NextResponse.json({ data: users });
};

export const POST = async (request: Request) => {
  const payload = await request.json();
  const { value, error } = normalizeUserInput(payload, true);
  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const totalUsers = await countUsers();
  const currentUser = await getCurrentUser();
  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";

  if (totalUsers > 0 && (!currentUser || !isAdmin)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // branch_admin must have a branch selected to create users
  if (currentUser?.role === "branch_admin" && !currentUser.currentBranch) {
    return NextResponse.json(
      { error: "Please select a branch before creating a user" },
      { status: 400 }
    );
  }

  // First user becomes super_admin, others default to staff
  const role = value.role ?? (totalUsers === 0 ? "super_admin" : "staff");
  const passwordHash = createPasswordHash(value.password ?? "");
  const newUser = await createUser({
    name: value.name,
    email: value.email,
    role,
    passwordHash,
  });

  // Assign the new user to the creator's branch
  const branchId = currentUser?.currentBranch?.id;
  if (branchId) {
    await addUserToBranch(newUser.id, branchId);
  }

  return NextResponse.json({ data: newUser });
};
