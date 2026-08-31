import {
  listLeads,
  getLead,
  listInteractions,
  listBranches,
  getSchoolById,
  getPool,
  hasPostgres
} from "../lib/db";
import { getGenerativeModel } from "../lib/vertex-ai";
import type { LeadStatus } from "../lib/types";

/**
 * List and filter leads across centers.
 */
export async function listLeadsHandler(args: {
  branchId?: number;
  status?: string;
  search?: string;
  limit?: number;
}) {
  const branchIds = args.branchId ? [args.branchId] : undefined;
  const leads = await listLeads({
    branchIds,
    status: args.status as LeadStatus | undefined,
    search: args.search,
  });

  const limit = args.limit ?? 50;
  const sliced = leads.slice(0, limit);

  return {
    total_found: leads.length,
    returned_count: sliced.length,
    leads: sliced.map((l) => ({
      id: l.id,
      name: l.name,
      phone: l.phone,
      parentName: l.parentName,
      status: l.status,
      branchId: l.branchId,
      branchName: l.branchName,
      schoolName: l.schoolName,
      followupDate: l.followupDate,
      lastCallLevel: l.lastCallLevel,
      priorityScore: l.priorityScore,
      updatedAt: l.updatedAt
    }))
  };
}

/**
 * Get comprehensive lead details with school context and history.
 */
export async function getLeadDetailsHandler(args: { leadId: number }) {
  const lead = await getLead(args.leadId);
  if (!lead) {
    throw new Error(`Lead with ID ${args.leadId} not found.`);
  }

  const interactions = await listInteractions(args.leadId);
  const school = lead.schoolId ? await getSchoolById(lead.schoolId) : null;

  return {
    lead,
    schoolContext: school ? {
      name: school.name,
      category: school.category,
      avgFees: school.avgFees,
      board: school.board,
      area: school.area,
      affordabilitySegment: school.affordabilitySegment,
    } : null,
    interactionsCount: interactions.length,
    interactionsTimeline: interactions.map((i) => ({
      id: i.id,
      date: i.createdAt,
      type: i.type,
      callLevel: i.callLevel,
      connectedOption: i.connectedOption,
      stream: i.stream,
      interestLevel: i.interestLevel,
      nextAction: i.nextAction,
      followupDate: i.followupDate,
      remarks: i.remarks,
      notes: i.notes,
      notInterestedReason: i.notInterestedReason
    }))
  };
}

/**
 * Get lead interaction timeline.
 */
export async function getLeadInteractionsHandler(args: { leadId: number }) {
  const interactions = await listInteractions(args.leadId);
  return {
    leadId: args.leadId,
    total_interactions: interactions.length,
    timeline: interactions
  };
}

/**
 * Branch-level conversion and pipeline analytics.
 */
export async function getBranchAnalyticsHandler(args: { branchId?: number }) {
  const pool = getPool();
  if (!pool || !hasPostgres()) {
    throw new Error("Database connection is not available.");
  }

  const branchFilter = args.branchId ? "WHERE l.branch_id = $1" : "";
  const params = args.branchId ? [args.branchId] : [];

  const statusQuery = `
    SELECT 
      l.status,
      COUNT(*)::int as count
    FROM leads l
    ${branchFilter}
    GROUP BY l.status
  `;

  const totalQuery = `
    SELECT COUNT(*)::int as total_leads
    FROM leads l
    ${branchFilter}
  `;

  const delayedQuery = `
    SELECT COUNT(*)::int as overdue_followups
    FROM leads l
    WHERE l.followup_date < CURRENT_DATE AND l.status NOT IN ('admitted', 'closed', 'lost')
    ${args.branchId ? "AND l.branch_id = $1" : ""}
  `;

  const branches = await listBranches();

  const [statusRes, totalRes, delayedRes] = await Promise.all([
    pool.query(statusQuery, params),
    pool.query(totalQuery, params),
    pool.query(delayedQuery, params),
  ]);

  return {
    branches: branches.map(b => ({ id: b.id, name: b.name, code: b.code })),
    total_leads: totalRes.rows[0]?.total_leads ?? 0,
    overdue_followups: delayedRes.rows[0]?.overdue_followups ?? 0,
    status_distribution: statusRes.rows.reduce((acc: Record<string, number>, row: any) => {
      acc[row.status] = row.count;
      return acc;
    }, {}),
    timestamp: new Date().toISOString()
  };
}

/**
 * Identify delayed follow-ups requiring immediate attention.
 */
export async function getDelayedFollowupsHandler(args: { branchId?: number; limit?: number }) {
  const pool = getPool();
  if (!pool || !hasPostgres()) {
    throw new Error("Database connection is not available.");
  }

  const limit = args.limit ?? 25;
  const branchFilter = args.branchId ? "AND l.branch_id = $1" : "";
  const params = args.branchId ? [args.branchId, limit] : [limit];
  const limitPlaceholder = args.branchId ? "$2" : "$1";

  const query = `
    SELECT 
      l.id,
      l.name,
      l.phone,
      l.parent_name,
      l.status,
      l.followup_date,
      (CURRENT_DATE - l.followup_date) AS days_overdue,
      b.name AS branch_name,
      s.name AS school_name,
      u.name AS assigned_staff,
      (
        SELECT notes 
        FROM lead_interactions 
        WHERE lead_id = l.id 
        ORDER BY created_at DESC 
        LIMIT 1
      ) AS last_interaction_notes
    FROM leads l
    LEFT JOIN branches b ON b.id = l.branch_id
    LEFT JOIN schools s ON s.id = l.school_id
    LEFT JOIN users u ON u.id = l.assigned_user_id
    WHERE l.followup_date < CURRENT_DATE
      AND l.status NOT IN ('admitted', 'closed', 'lost')
      ${branchFilter}
    ORDER BY days_overdue DESC, l.id DESC
    LIMIT ${limitPlaceholder}
  `;

  const result = await pool.query(query, params);
  return {
    total_overdue_returned: result.rows.length,
    leads: result.rows.map((row: any) => ({
      id: row.id,
      name: row.name,
      phone: row.phone,
      parentName: row.parent_name,
      status: row.status,
      branchName: row.branch_name,
      schoolName: row.school_name,
      assignedStaff: row.assigned_staff,
      followupDate: row.followup_date ? new Date(row.followup_date).toISOString().slice(0, 10) : null,
      daysOverdue: Number(row.days_overdue),
      lastInteractionNotes: row.last_interaction_notes ?? null
    }))
  };
}

/**
 * Evaluate Next Best Action using Vertex AI or analytical heuristics.
 */
export async function analyzeLeadNbaHandler(args: { leadId: number }) {
  const leadDetails = await getLeadDetailsHandler({ leadId: args.leadId });
  const lead = leadDetails.lead;
  const interactions = leadDetails.interactionsTimeline;
  const schoolContext = leadDetails.schoolContext;

  const lastInteraction = interactions[0];
  const notes = lastInteraction?.notes || lead.comments || "No notes available";
  const interestLevel = lastInteraction?.interestLevel || "medium";
  const callLevel = lastInteraction?.callLevel || "L1";

  const interactionsSummary = interactions
    .map(i => `[${new Date(i.date).toISOString().slice(0, 10)}] Type: ${i.type} | Level: ${i.callLevel} | Interest: ${i.interestLevel} | Action: ${i.nextAction} | Notes: ${i.notes}`)
    .join("\n");

  const prompt = `You are an Admissions Counseling AI Expert analyzing a student lead for conversion optimization.
Return ONLY JSON format:
{
  "recommended_action": "...",
  "reason": "...",
  "suggested_followup_days": number,
  "conversion_priority": "high | medium | low",
  "suggested_counselor_talking_points": ["point 1", "point 2"],
  "risk_assessment": "..."
}

Lead Context:
- Student Name: ${lead.name}
- Parent Name: ${lead.parentName || "Not provided"}
- Current Status: ${lead.status}
- School Profile: ${JSON.stringify(schoolContext || { name: lead.schoolName || "Unknown" }, null, 2)}
- Last Interaction Notes: ${notes}
- Interest Level: ${interestLevel}
- Call Level: ${callLevel}
- Interaction History Timeline:
${interactionsSummary || "None recorded"}`;

  try {
    const generativeModel = await getGenerativeModel("gemini-1.5-flash");
    const result = await generativeModel.generateContent({ contents: [{ role: "user", parts: [{ text: prompt }] }] });
    const text = result.response.candidates?.[0]?.content?.parts?.[0]?.text || "";
    
    // Parse JSON
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end !== -1) {
      const parsed = JSON.parse(text.slice(start, end + 1));
      return {
        lead_id: lead.id,
        lead_name: lead.name,
        branch_name: lead.branchName,
        ai_recommendation: parsed,
        lead_summary: {
          status: lead.status,
          interactions_count: interactions.length,
          last_contact: lastInteraction?.date || null
        }
      };
    }
  } catch (error: any) {
    console.warn("AI Generation fallback:", error.message);
  }

  // Heuristic Fallback
  return {
    lead_id: lead.id,
    lead_name: lead.name,
    branch_name: lead.branchName,
    ai_recommendation: {
      recommended_action: "Schedule a personalized campus visit or parent counseling session",
      reason: "Direct engagement has the highest conversion propensity for admissions",
      suggested_followup_days: 2,
      conversion_priority: interestLevel === "high" ? "high" : "medium",
      suggested_counselor_talking_points: [
        "Inquire about student curriculum and academic interests",
        "Offer a guided walkthrough of branch facilities and faculty interaction"
      ],
      risk_assessment: "Delayed follow-up beyond 3 days increases competitor consideration"
    },
    lead_summary: {
      status: lead.status,
      interactions_count: interactions.length,
      last_contact: lastInteraction?.date || null
    }
  };
}

/**
 * Execute safe read-only SQL queries for custom cohort reporting and deep analytics.
 */
export async function queryLeadsCustomSqlHandler(args: { sql: string }) {
  const pool = getPool();
  if (!pool || !hasPostgres()) {
    throw new Error("Database connection is not available.");
  }

  const queryTrimmed = args.sql.trim();

  // Safety validation: only allow SELECT queries
  const isSelect = /^SELECT\b/i.test(queryTrimmed) || /^WITH\b/i.test(queryTrimmed);
  const hasDangerousKeywords = /\b(DROP|DELETE|INSERT|UPDATE|ALTER|TRUNCATE|GRANT|REVOKE|CREATE)\b/i.test(queryTrimmed);

  if (!isSelect || hasDangerousKeywords) {
    throw new Error("Security Violation: Only read-only SELECT / WITH queries are allowed.");
  }

  const result = await pool.query(queryTrimmed);
  return {
    row_count: result.rows.length,
    rows: result.rows
  };
}
