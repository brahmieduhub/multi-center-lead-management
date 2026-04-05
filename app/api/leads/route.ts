import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { countLeads, createLead, getStorageMode, listLeads } from "@/lib/db";
import { normalizeLeadInput } from "@/lib/types";

export const GET = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const schoolIdRaw = searchParams.get("schoolId");
  const schoolId = schoolIdRaw ? Number(schoolIdRaw) : undefined;
  const status = searchParams.get("status") ?? undefined;
  const followupDate = searchParams.get("followupDate") ?? undefined;
  const callFilter = searchParams.get("callFilter") ?? undefined;
  const interestFilter = searchParams.get("interestFilter") ?? undefined;
  const search = searchParams.get("search") ?? undefined;
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Math.min(Number(searchParams.get("pageSize") ?? "50"), 200);
  const offset = (page - 1) * pageSize;

  const filters =
    user.role === "admin"
      ? {
          schoolId: Number.isFinite(schoolId) ? schoolId : undefined,
          status: status as any,
          followupDate,
          limit: pageSize,
          offset
        }
      : {
          assignedUserId: user.id,
          schoolId: Number.isFinite(schoolId) ? schoolId : undefined,
          status: status as any,
          followupDate,
          callFilter,
          interestFilter,
          search,
          limit: pageSize,
          offset
        };

  const [leads, total] = await Promise.all([
    listLeads(filters),
    countLeads(filters)
  ]);

  return NextResponse.json({
    data: leads,
    total,
    page,
    pageSize,
    storage: getStorageMode()
  });
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const payload = await request.json();
  const { value, error } = normalizeLeadInput(payload);

  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const lead = await createLead({
    ...value,
    assignedUserId: user.role === "admin" ? value.assignedUserId ?? null : user.id
  });
  return NextResponse.json({ data: lead });
};
