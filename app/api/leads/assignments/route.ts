import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { bulkAssignLeads, listLeadIdsForAssignment, getUserBranches } from "@/lib/db";

type Payload = {
  schoolId?: number | null;
  status?: string | null;
  assignmentStatus?: "all" | "assigned" | "unassigned";
  counselorIds?: number[];
  assignedDates?: string[];
  skipPositiveInteractions?: boolean;
  skipClosedStatus?: boolean;
};

export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  const isAdmin = user?.role === "super_admin" || user?.role === "branch_admin";
  if (!user || !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const payload = (await request.json()) as Payload;
  const counselorIds = Array.isArray(payload.counselorIds)
    ? payload.counselorIds.filter((id) => Number.isFinite(id))
    : [];

  if (counselorIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one counselor" },
      { status: 400 }
    );
  }

  // Get user's accessible branches for filtering
  const userBranches = await getUserBranches(user.id);
  const branchIds = userBranches.map(b => b.id);

  // If current branch is set and user has access to it, filter by it
  const currentBranchId = user.currentBranch?.id;
  const effectiveBranchIds = currentBranchId && branchIds.includes(currentBranchId)
    ? [currentBranchId]
    : branchIds.length > 0 ? branchIds : undefined;

  const leadIds = await listLeadIdsForAssignment({
    schoolId:
      typeof payload.schoolId === "number" ? payload.schoolId : undefined,
    status: (payload.status as any) || undefined,
    assignmentStatus: payload.assignmentStatus ?? "all",
    skipPositiveInteractions: payload.skipPositiveInteractions ?? false,
    skipClosedStatus: payload.skipClosedStatus ?? false,
    branchIds: effectiveBranchIds
  });

  if (leadIds.length === 0) {
    return NextResponse.json({
      data: {
        totalLeads: 0,
        assigned: 0,
        perCounselor: counselorIds.map((id) => ({ id, count: 0 }))
      }
    });
  }

  const buckets = new Map<number, number[]>();
  leadIds.forEach((leadId, idx) => {
    const counselorId = counselorIds[idx % counselorIds.length];
    const existing = buckets.get(counselorId) ?? [];
    existing.push(leadId);
    buckets.set(counselorId, existing);
  });

  const perCounselor = Array.from(buckets.entries()).map(([id, ids]) => ({
    id,
    count: ids.length
  }));

  const assignedDates = Array.isArray(payload.assignedDates)
    ? payload.assignedDates.filter((d) => typeof d === "string" && d.length > 0)
    : [];

  for (const [counselorId, assignedLeadIds] of buckets.entries()) {
    if (assignedLeadIds.length > 0) {
      await bulkAssignLeads(assignedLeadIds, counselorId, assignedDates);
    }
  }

  return NextResponse.json({
    data: {
      totalLeads: leadIds.length,
      assigned: leadIds.length,
      perCounselor
    }
  });
};
