import { NextResponse } from "next/server";
import { createPasswordHash, getCurrentUser } from "@/lib/auth";
import { addUserToBranch, countUsers, createUser, getUserBranches, listUsers } from "@/lib/db";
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

  // Determine branch filter based on user role
  let branchIds: number[] | undefined;
  if (user.role === "super_admin") {
    // super_admin sees all users (no branch filter) unless they have a current branch selected
    if (user.currentBranch?.id) {
      branchIds = [user.currentBranch.id];
    }
    // else: no branch filter, see all users
  } else {
    // branch_admin and staff: only see users from their assigned branches
    const userBranches = await getUserBranches(user.id);
    branchIds = userBranches.map(b => b.id);
    if (branchIds.length === 0) {
      // User has no branch access, return empty
      return NextResponse.json({ data: [] });
    }
  }

  const users = await listUsers({ name, role, createdFrom, createdTo, branchIds });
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

  // First user becomes super_admin, others default to staff
  const role = value.role ?? (totalUsers === 0 ? "super_admin" : "staff");
  const passwordHash = createPasswordHash(value.password ?? "");
  const newUser = await createUser({
    name: value.name,
    email: value.email,
    role,
    passwordHash,
  });

  // Assign the new user to branches from the payload (if provided)
  const branchIds = payload.branchIds as number[] | undefined;
  if (branchIds && branchIds.length > 0) {
    for (const branchId of branchIds) {
      await addUserToBranch(newUser.id, branchId);
    }
  }

  return NextResponse.json({ data: newUser });
};
