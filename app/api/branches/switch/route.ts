import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, switchBranch } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const branchId = body.branchId === null ? null : Number(body.branchId);

    if (branchId !== null && Number.isNaN(branchId)) {
      return NextResponse.json(
        { error: "Invalid branch ID" },
        { status: 400 }
      );
    }

    await switchBranch(branchId);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to switch branch" },
      { status: 400 }
    );
  }
}
