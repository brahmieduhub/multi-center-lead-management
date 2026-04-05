import { NextResponse } from "next/server";
import { deleteAllLeads } from "@/lib/db";

export const POST = async () => {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Clearing data not allowed in production" },
      { status: 403 }
    );
  }

  try {
    await deleteAllLeads({ deleteSchools: true });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to clear data" },
      { status: 500 }
    );
  }
};
