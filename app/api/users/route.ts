import { NextResponse } from "next/server";
import { createPasswordHash, getCurrentUser } from "@/lib/auth";
import { countUsers, createUser, listUsers } from "@/lib/db";
import { normalizeUserInput } from "@/lib/types";

export const GET = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name") ?? undefined;
  const role = (searchParams.get("role") as "admin" | "staff" | null) ?? undefined;
  const createdFrom = searchParams.get("createdFrom") ?? undefined;
  const createdTo = searchParams.get("createdTo") ?? undefined;

  const users = await listUsers({
    name,
    role: role ?? undefined,
    createdFrom,
    createdTo
  });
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
  if (totalUsers > 0 && (!currentUser || currentUser.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const role = value.role ?? (totalUsers === 0 ? "admin" : "staff");
  const passwordHash = createPasswordHash(value.password ?? "");
  const user = await createUser({
    name: value.name,
    email: value.email,
    role,
    passwordHash
  });
  return NextResponse.json({ data: user });
};
