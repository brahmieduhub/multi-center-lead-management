import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { countLeads, createLead, getStorageMode, listLeads, getDatabaseInfo } from "@/lib/db";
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
  const assignedUserIdRaw = searchParams.get("assignedUserId");
  // "unassigned" means explicitly unassigned leads (assignedUserId = null)
  const assignedUserIdFilter = assignedUserIdRaw === "unassigned"
    ? null
    : assignedUserIdRaw ? Number(assignedUserIdRaw) : undefined;
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Math.min(Number(searchParams.get("pageSize") ?? "50"), 200);
  const offset = (page - 1) * pageSize;

  // For super_admin with no current branch, show all branches
  const branchId = user.role === "super_admin" && !user.currentBranch
    ? undefined
    : user.currentBranch?.id;

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";

  const filters = isAdmin
    ? {
        branchId,
        schoolId: Number.isFinite(schoolId) ? schoolId : undefined,
        status: status as any,
        followupDate,
        assignedUserId: assignedUserIdFilter,
        interestFilter,
        search,
        limit: pageSize,
        offset
      }
    : {
        branchId,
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
    storage: getStorageMode(),
    databaseInfo: getDatabaseInfo()
  });
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Validate branch selection
  if (!user.currentBranch) {
    return NextResponse.json(
      { error: "Please select a branch before creating a lead" },
      { status: 400 }
    );
  }

  const payload = await request.json();
  const { value, error } = normalizeLeadInput(payload);

  if (error || !value) {
    return NextResponse.json({ error }, { status: 400 });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";

  const lead = await createLead({
    ...value,
    branchId: user.currentBranch.id,
    assignedUserId: isAdmin ? value.assignedUserId ?? null : user.id
  });
  return NextResponse.json({ data: lead });
};
