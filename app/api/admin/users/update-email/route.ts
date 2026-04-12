import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { updateUserEmail } from "@/lib/db";

export const POST = async (req: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const oldEmail =
    typeof body?.oldEmail === "string" ? body.oldEmail.trim() : "";
  const newEmail =
    typeof body?.newEmail === "string" ? body.newEmail.trim() : "";

  if (!oldEmail || !newEmail) {
    return NextResponse.json(
      { error: "oldEmail and newEmail are required" },
      { status: 400 }
    );
  }

  const updated = await updateUserEmail(oldEmail, newEmail);
  if (!updated) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ data: updated });
};
