import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createSchool, listSchools } from "@/lib/db";

export const GET = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const assignedTo = searchParams.get("assignedTo");
  const assignedUserId = assignedTo ? Number(assignedTo) : undefined;

  const schools = await listSchools(assignedUserId);
  return NextResponse.json({ data: schools });
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const payload = await request.json();
  const name = typeof payload?.name === "string" ? payload.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const school = await createSchool(name);
  return NextResponse.json({ data: school });
};
