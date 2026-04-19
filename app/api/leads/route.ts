import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  countLeads,
  createLead,
  getStorageMode,
  listLeads,
  getDatabaseInfo,
  getUserBranches,
  type LeadSortMode
} from "@/lib/db";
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
  const sortParam = searchParams.get("sort");
  const sort: LeadSortMode = sortParam === "priority" ? "priority" : "followup";

  // Get all branches the user has access to
  const userBranches = await getUserBranches(user.id);
  const branchIds = userBranches.map(b => b.id);

  console.log('[leads API] User:', user.id, user.name, 'Role:', user.role);
  console.log('[leads API] User branches:', branchIds);
  console.log('[leads API] Current branch:', user.currentBranch?.id);

  // If user has no branch access, return empty
  if (branchIds.length === 0) {
    console.log('[leads API] No branch access, returning empty');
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
  console.log('[leads API] currentBranchId from user:', currentBranchId);
  console.log('[leads API] All accessible branchIds:', branchIds);

  const effectiveBranchIds = currentBranchId && branchIds.includes(currentBranchId)
    ? [currentBranchId] // Show only current branch if selected
    : branchIds; // Otherwise show all accessible branches

  console.log('[leads API] effectiveBranchIds:', effectiveBranchIds);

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
        offset,
        sort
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
        offset,
        sort
      };

  console.log('[leads API] Filters:', JSON.stringify(filters, null, 2));

  const [leads, total] = await Promise.all([
    listLeads(filters),
    countLeads(filters)
  ]);

  console.log('[leads API] Results:', leads.length, 'of', total, 'total leads');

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
