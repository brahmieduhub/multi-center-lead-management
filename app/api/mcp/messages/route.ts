import { NextRequest, NextResponse } from "next/server";
import { POST as handleMcpPost, OPTIONS as handleMcpOptions } from "../route";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return handleMcpOptions();
}

export async function POST(request: NextRequest) {
  return handleMcpPost(request);
}
