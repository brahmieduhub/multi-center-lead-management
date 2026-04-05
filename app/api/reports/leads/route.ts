import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getPool, hasPostgres, listLeads, listInteractions } from "@/lib/db";
import type { Lead, Interaction } from "@/lib/types";

type ReportFilters = {
  schoolId?: number;
  status?: string;
  interestLevel?: string;
  callLevel?: string;
  assignedUserId?: number | null;
  dateFrom?: string;
  dateTo?: string;
  hasFollowup?: boolean;
};

type ReportRow = Lead & {
  interactionCount: number;
  lastInteractionDate: string | null;
  lastInterestLevel: string | null;
  lastCallLevel: string | null;
  lastNextAction: string | null;
  totalCalls: number;
  connectedCalls: number;
  notConnectedCalls: number;
  positiveCount: number;
  warmCount: number;
};

export const GET = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  
  const filters: ReportFilters = {};
  
  const schoolIdRaw = searchParams.get("schoolId");
  if (schoolIdRaw) filters.schoolId = Number(schoolIdRaw);
  
  const status = searchParams.get("status");
  if (status) filters.status = status;
  
  const interestLevel = searchParams.get("interestLevel");
  if (interestLevel) filters.interestLevel = interestLevel;
  
  const callLevel = searchParams.get("callLevel");
  if (callLevel) filters.callLevel = callLevel;
  
  const assignedUserIdRaw = searchParams.get("assignedUserId");
  if (assignedUserIdRaw === "null") {
    filters.assignedUserId = null;
  } else if (assignedUserIdRaw) {
    filters.assignedUserId = Number(assignedUserIdRaw);
  }
  
  const dateFrom = searchParams.get("dateFrom");
  if (dateFrom) filters.dateFrom = dateFrom;
  
  const dateTo = searchParams.get("dateTo");
  if (dateTo) filters.dateTo = dateTo;
  
  const hasFollowup = searchParams.get("hasFollowup");
  if (hasFollowup === "true") filters.hasFollowup = true;
  if (hasFollowup === "false") filters.hasFollowup = false;

  try {
    const data = await generateReport(filters);
    return NextResponse.json({ data });
  } catch (error) {
    console.error("Report error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to generate report" },
      { status: 500 }
    );
  }
};

async function generateReport(filters: ReportFilters): Promise<ReportRow[]> {
  // Get all leads using existing listLeads function
  const leadFilters = {
    schoolId: filters.schoolId,
    status: filters.status as any,
    assignedUserId: filters.assignedUserId,
    limit: 10000 // Get all leads
  };
  
  let leads = await listLeads(leadFilters);
  
  // Apply additional date filters
  if (filters.dateFrom || filters.dateTo) {
    leads = leads.filter((lead: Lead) => {
      const created = new Date(lead.createdAt);
      if (filters.dateFrom && created < new Date(filters.dateFrom)) return false;
      if (filters.dateTo && created > new Date(filters.dateTo)) return false;
      return true;
    });
  }
  
  if (filters.hasFollowup === true) {
    leads = leads.filter((lead: Lead) => lead.followupDate !== null);
  } else if (filters.hasFollowup === false) {
    leads = leads.filter((lead: Lead) => lead.followupDate === null);
  }

  // Calculate interaction stats for each lead
  const result: ReportRow[] = [];
  for (const lead of leads) {
    const interactions = await listInteractions(lead.id);
    
    const totalCalls = interactions.length;
    const connectedCalls = interactions.filter((i: Interaction) => i.callLevel === "connected").length;
    const notConnectedCalls = interactions.filter((i: Interaction) => i.callLevel === "not_connected").length;
    const positiveCount = interactions.filter((i: Interaction) => i.interestLevel === "Positive").length;
    const warmCount = interactions.filter((i: Interaction) => i.interestLevel === "Warm").length;
    
    const sortedInteractions = interactions.sort((a: Interaction, b: Interaction) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const lastInteraction = sortedInteractions[0];
    
    result.push({
      ...lead,
      interactionCount: totalCalls,
      lastInteractionDate: lastInteraction?.createdAt ?? null,
      lastInterestLevel: lastInteraction?.interestLevel ?? null,
      lastCallLevel: lastInteraction?.callLevel ?? null,
      lastNextAction: lastInteraction?.nextAction ?? null,
      totalCalls,
      connectedCalls,
      notConnectedCalls,
      positiveCount,
      warmCount
    });
  }

  // Apply interaction-based filters
  let filtered = result;
  if (filters.interestLevel) {
    filtered = filtered.filter((r: ReportRow) => r.lastInterestLevel === filters.interestLevel);
  }
  if (filters.callLevel) {
    filtered = filtered.filter((r: ReportRow) => r.lastCallLevel === filters.callLevel);
  }

  return filtered;
}
