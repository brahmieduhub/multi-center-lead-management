import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { countLeads, createLead, getStorageMode, listLeads, getDatabaseInfo, getUserBranches } from "@/lib/db";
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

  // Get all branches the user has access to
  const userBranches = await getUserBranches(user.id);
  const branchIds = userBranches.map(b => b.id);

  // If user has no branch access, return empty
  if (branchIds.length === 0) {
    return NextResponse.json({
      data: [],
      total: 0,
      page,
      pageSize,
      storage: getStorageMode(),
      databaseInfo: getDatabaseInfo()
    });
  }

  const isAdmin = user.role === "super_admin" || user.role === "branch_admin";

  // If current branch is set and user has access to it, filter by it too
  const currentBranchId = user.currentBranch?.id;
  const effectiveBranchIds = currentBranchId && branchIds.includes(currentBranchId)
    ? [currentBranchId] // Show only current branch if selected
    : branchIds; // Otherwise show all accessible branches

  const filters = isAdmin
    ? {
        branchIds: effectiveBranchIds,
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
        branchIds: effectiveBranchIds,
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
