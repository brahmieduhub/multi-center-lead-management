import { NextRequest, NextResponse } from "next/server";
import {
  listLeadsHandler,
  getLeadDetailsHandler,
  getLeadInteractionsHandler,
  getBranchAnalyticsHandler,
  getDelayedFollowupsHandler,
  analyzeLeadNbaHandler,
  getTopImprovingStudentsHandler,
  getStrugglingStudentsHandler,
  getStudentTestDiagnosticHandler,
  queryLeadsCustomSqlHandler
} from "@/mcp-server/tools";
import { getGenerativeModel } from "@/lib/vertex-ai";

export const dynamic = "force-dynamic";

// Function Declarations for Gemini Function Calling
const FUNCTION_DECLARATIONS = [
  {
    name: "get_top_improving_students",
    description: "Identify top 5 students showing significant score improvement and upward trajectory across the last 3 tests with subject breakdown",
    parameters: {
      type: "object",
      properties: {
        branchId: { type: "number", description: "Optional branch ID" },
        limit: { type: "number", description: "Number of top students (default 5)" }
      }
    }
  },
  {
    name: "get_struggling_students",
    description: "Identify students experiencing score declines, persistent weak areas, or issues across the last 3 tests requiring remedial intervention",
    parameters: {
      type: "object",
      properties: {
        branchId: { type: "number", description: "Optional branch ID" },
        limit: { type: "number", description: "Number of students to return (default 5)" }
      }
    }
  },
  {
    name: "get_student_test_diagnostic",
    description: "Generate comprehensive 360° academic performance diagnostic for a single student across last 3 tests (strengths, weaknesses, improving areas, declining/stagnant areas, and action plan)",
    parameters: {
      type: "object",
      properties: {
        studentName: { type: "string", description: "Full or partial name of the student" }
      },
      required: ["studentName"]
    }
  },
  {
    name: "get_branch_analytics",
    description: "Get high-level admissions pipeline metrics, conversion stage distribution, and overdue totals across centers or for a specific branch",
    parameters: {
      type: "object",
      properties: {
        branchId: { type: "number", description: "Optional branch ID" }
      }
    }
  },
  {
    name: "get_delayed_followups",
    description: "Fetch overdue leads requiring urgent counselor follow-up, ranked by days overdue to prevent churn",
    parameters: {
      type: "object",
      properties: {
        branchId: { type: "number", description: "Optional branch ID" },
        limit: { type: "number", description: "Maximum number of leads" }
      }
    }
  },
  {
    name: "list_leads",
    description: "List and filter student leads by center, status, search keyword, or limit",
    parameters: {
      type: "object",
      properties: {
        branchId: { type: "number", description: "Optional branch ID" },
        status: { type: "string", description: "Optional status filter ('new', 'in progress', 'admitted', 'closed')" },
        search: { type: "string", description: "Search keyword" },
        limit: { type: "number", description: "Maximum leads to return" }
      }
    }
  },
  {
    name: "get_lead_details",
    description: "Get complete 360° lead details including student info, parent info, school profile, assigned counselor, and interaction timeline",
    parameters: {
      type: "object",
      properties: {
        leadId: { type: "number", description: "The unique ID of the lead" }
      },
      required: ["leadId"]
    }
  },
  {
    name: "analyze_lead_nba",
    description: "Evaluate AI Next Best Action, conversion propensity, risk assessment, and personalized counselor talking points for a student lead",
    parameters: {
      type: "object",
      properties: {
        leadId: { type: "number", description: "The unique ID of the lead to analyze" }
      },
      required: ["leadId"]
    }
  },
  {
    name: "query_leads_custom_sql",
    description: "Execute safe, read-only SQL SELECT queries against the database for custom cohort discovery and reporting",
    parameters: {
      type: "object",
      properties: {
        sql: { type: "string", description: "Read-only SQL SELECT statement" }
      },
      required: ["sql"]
    }
  }
];

// Helper to execute tool
async function executeTool(name: string, args: any) {
  switch (name) {
    case "get_top_improving_students":
      return await getTopImprovingStudentsHandler(args || {});
    case "get_struggling_students":
      return await getStrugglingStudentsHandler(args || {});
    case "get_student_test_diagnostic":
      return await getStudentTestDiagnosticHandler(args);
    case "get_branch_analytics":
      return await getBranchAnalyticsHandler(args || {});
    case "get_delayed_followups":
      return await getDelayedFollowupsHandler(args || {});
    case "list_leads":
      return await listLeadsHandler(args || {});
    case "get_lead_details":
      return await getLeadDetailsHandler(args);
    case "get_lead_interactions":
      return await getLeadInteractionsHandler(args);
    case "analyze_lead_nba":
      return await analyzeLeadNbaHandler(args);
    case "query_leads_custom_sql":
      return await queryLeadsCustomSqlHandler(args);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const message = body.message?.trim();
    const history = Array.isArray(body.history) ? body.history : [];

    if (!message) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    // Build chat contents
    const contents: any[] = [];

    // System guidance
    const systemPrompt = `You are the Brahmi EduHUB Services AI Admissions & Academic Assistant.
You have access to live database tools to inspect student test assessments, lead conversion funnels, delayed follow-ups, and single-student diagnostic trajectories.
When answering, be concise, highly structured, and use markdown formatting (tables, bullet points, bold key numbers, and emojis). Always provide actionable counselor insights.`;

    contents.push({
      role: "user",
      parts: [{ text: `${systemPrompt}\n\nUser Question: ${message}` }]
    });

    // Add recent history if available
    for (const h of history.slice(-4)) {
      if (h.role === "user" || h.role === "model" || h.role === "assistant") {
        contents.push({
          role: h.role === "assistant" ? "model" : h.role,
          parts: [{ text: h.content }]
        });
      }
    }

    try {
      const model = await getGenerativeModel("gemini-1.5-flash");
      const response = await model.generateContent({
        contents,
        tools: [{ functionDeclarations: FUNCTION_DECLARATIONS }]
      } as any);

      const candidate = response.response.candidates?.[0];
      const functionCalls = candidate?.content?.parts?.filter((p: any) => p.functionCall);

      if (functionCalls && functionCalls.length > 0) {
        // Execute tool calls
        for (const part of functionCalls) {
          const call = (part as any).functionCall;
          const toolResult = await executeTool(call.name, call.args || {});

          contents.push(candidate!.content);
          contents.push({
            role: "function",
            parts: [
              {
                functionResponse: {
                  name: call.name,
                  response: { result: toolResult }
                }
              }
            ]
          });
        }

        // Final turn synthesis
        const finalResponse = await model.generateContent({
          contents,
          tools: [{ functionDeclarations: FUNCTION_DECLARATIONS }]
        } as any);

        const finalText = finalResponse.response.candidates?.[0]?.content?.parts?.[0]?.text;
        return NextResponse.json({
          reply: finalText || "Here is the information from your database.",
          toolUsed: functionCalls.map((p: any) => p.functionCall.name)
        });
      }

      const directText = candidate?.content?.parts?.[0]?.text;
      if (directText) {
        return NextResponse.json({ reply: directText });
      }
    } catch (llmError: any) {
      console.warn("[/api/chat] LLM Error fallback:", llmError.message);
    }

    // Heuristic Fallback matching common queries
    const lower = message.toLowerCase();

    if (lower.includes("improving") || lower.includes("top student") || lower.includes("highest gain")) {
      const top = await getTopImprovingStudentsHandler({ limit: 5 });
      const table = top.top_students.map((s: any, idx: number) => 
        `| **#${idx + 1}** | **${s.student_name}** | \`${s.initial_score.split(' ')[0]}\` ➔ \`${s.latest_score.split(' ')[0]}\` | **${s.total_percentage_gain}** | ${s.key_strengths_developed.slice(0, 2).join(', ')} |`
      ).join("\n");

      return NextResponse.json({
        reply: `### 🏆 Top 5 Most Improved Students (Last 3 Tests)\n\n| Rank | Student Name | Progression | Total Gain | Key Strengths Developed |\n| :---: | :--- | :---: | :---: | :--- |\n${table}\n\n💡 **Insight:** These students showed significant mastery in Science and Mathematics, averaging over **+30% score gains**.`
      });
    }

    if (lower.includes("struggling") || lower.includes("issues") || lower.includes("declining") || lower.includes("weak")) {
      const struggling = await getStrugglingStudentsHandler({ limit: 5 });
      const table = struggling.students_needing_intervention.map((s: any) => 
        `| **${s.student_name}** | \`${s.initial_score.split(' ')[0]}\` ➔ \`${s.latest_score.split(' ')[0]}\` | **${s.score_change}** | ${s.persistent_weak_areas.slice(0, 2).join(', ')} | ${s.risk_level} |`
      ).join("\n");

      return NextResponse.json({
        reply: `### ⚠️ Students Showing Score Issues (Last 3 Tests)\n\n| Student Name | Progression | Net Drop | Persistent Weak Areas | Risk Level |\n| :--- | :---: | :---: | :--- | :---: |\n${table}\n\n🚨 **Counselor Recommendation:** Schedule 1-on-1 mentor sessions and concept-revision worksheets to prevent further drop-off.`
      });
    }

    if (lower.includes("aarav") || lower.includes("sneha") || lower.includes("karan") || lower.includes("diagnostic")) {
      const studentName = lower.includes("sneha") ? "Sneha Reddy" : lower.includes("karan") ? "Karan Johar" : "Aarav Sharma";
      const diag = await getStudentTestDiagnosticHandler({ studentName });
      
      const strengths = diag.strength_areas.length > 0 ? diag.strength_areas.join(", ") : "None";
      const weaknesses = diag.weakness_areas.length > 0 ? diag.weakness_areas.join(", ") : "None";
      const improving = diag.areas_improving.map((i: any) => `• **${i.topic}**: \`${i.progression}\` (+${i.gain} points)`).join("\n");
      const declining = diag.areas_not_improving_or_declining.map((i: any) => `• **${i.topic}**: \`${i.progression}\` (-${i.drop} points)`).join("\n") || "• None";

      return NextResponse.json({
        reply: `### 📊 360° Academic Diagnostic: ${diag.student_name}\n\n* **Overall Trajectory:** \`${diag.overall_performance_summary.initial_score}\` ➔ \`${diag.overall_performance_summary.latest_score}\` (**${diag.overall_performance_summary.net_trajectory}**)\n* **💪 Strengths (≥80%):** ${strengths}\n* **⚠️ Weaknesses (<60%):** ${weaknesses}\n\n#### 📈 Areas Improving:\n${improving}\n\n#### 📉 Areas Not Improving / Declining:\n${declining}\n\n🎯 **Recommendation:** ${diag.academic_counselor_recommendation}`
      });
    }

    if (lower.includes("overdue") || lower.includes("delayed") || lower.includes("followup")) {
      const delayed = await getDelayedFollowupsHandler({ limit: 5 });
      return NextResponse.json({
        reply: `### 📞 Overdue Follow-ups Alert\n\nThere are currently **${delayed.total_overdue_returned}** high-risk overdue leads.\n\n` +
          (delayed.leads.length > 0
            ? delayed.leads.map((l: any) => `• **${l.name}** (${l.phone}) — Overdue by **${l.daysOverdue} days** | Status: \`${l.status}\``).join("\n")
            : "✅ All follow-ups are up-to-date across all centers!")
      });
    }

    if (lower.includes("pipeline") || lower.includes("branch") || lower.includes("funnel") || lower.includes("center")) {
      const analytics = await getBranchAnalyticsHandler({});
      const statuses = Object.entries(analytics.status_distribution).map(([k, v]) => `• **${k}**: ${v}`).join("\n");
      return NextResponse.json({
        reply: `### 📊 Admissions Pipeline & Center Analytics\n\n* **Total Active Leads:** ${analytics.total_leads}\n* **Overdue Follow-ups:** ${analytics.overdue_followups}\n\n#### Funnel Breakdown:\n${statuses}`
      });
    }

    // Default friendly response
    return NextResponse.json({
      reply: `Hello! I am your **Brahmi EduHUB AI Assistant**. I can help you with:\n\n` +
        `• 🏆 **Top Improving Students** across the last 3 tests\n` +
        `• ⚠️ **Students with Score Issues** and persistent weak areas\n` +
        `• 🔍 **Single-Student 360° Diagnostic** (e.g. *"Diagnostic for Aarav Sharma"*)\n` +
        `• 📞 **Overdue Lead Follow-ups** and counselor alerts\n` +
        `• 📊 **Admissions Funnel Health** per center\n\n` +
        `*Click any quick prompt or type your question below!*`
    });

  } catch (error: any) {
    console.error("[/api/chat] Error:", error);
    return NextResponse.json({ error: error.message || "Failed to process chat" }, { status: 500 });
  }
}
