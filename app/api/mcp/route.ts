import { NextRequest, NextResponse } from "next/server";
import {
  listLeadsHandler,
  getLeadDetailsHandler,
  getLeadInteractionsHandler,
  getBranchAnalyticsHandler,
  getDelayedFollowupsHandler,
  analyzeLeadNbaHandler,
  queryLeadsCustomSqlHandler,
  getTopImprovingStudentsHandler,
  getStrugglingStudentsHandler,
  getStudentTestDiagnosticHandler
} from "@/mcp-server/tools";

export const dynamic = "force-dynamic";

// Standard MCP Tool Definitions
const MCP_TOOLS = [
  {
    name: "list_leads",
    description: "List and filter student leads by center, status, search keyword, or limit",
    inputSchema: {
      type: "object",
      properties: {
        branchId: { type: "number", description: "Optional branch/center ID" },
        status: { type: "string", description: "Optional status filter (e.g. 'new', 'in progress', 'admitted', 'closed')" },
        search: { type: "string", description: "Search keyword matching student name, parent name, or phone" },
        limit: { type: "number", description: "Maximum number of leads to return (default 50)" }
      }
    }
  },
  {
    name: "get_lead_details",
    description: "Get complete 360° lead details including student info, parent info, school profile, assigned counselor, and interaction timeline",
    inputSchema: {
      type: "object",
      properties: {
        leadId: { type: "number", description: "The unique ID of the lead" }
      },
      required: ["leadId"]
    }
  },
  {
    name: "get_lead_interactions",
    description: "Get full chronological call interaction history, notes, interest levels, and counselor remarks for a student lead",
    inputSchema: {
      type: "object",
      properties: {
        leadId: { type: "number", description: "The unique ID of the lead" }
      },
      required: ["leadId"]
    }
  },
  {
    name: "get_branch_analytics",
    description: "Get high-level pipeline metrics, conversion stage distribution, and overdue totals across centers or for a specific branch",
    inputSchema: {
      type: "object",
      properties: {
        branchId: { type: "number", description: "Optional branch ID to filter for a single center" }
      }
    }
  },
  {
    name: "get_delayed_followups",
    description: "Fetch overdue leads requiring urgent counselor follow-up, ranked by days overdue to prevent churn",
    inputSchema: {
      type: "object",
      properties: {
        branchId: { type: "number", description: "Optional branch ID to filter by center" },
        limit: { type: "number", description: "Maximum number of overdue leads to return (default 25)" }
      }
    }
  },
  {
    name: "analyze_lead_nba",
    description: "Evaluate AI Next Best Action, conversion propensity, risk assessment, and personalized counselor talking points for a student lead",
    inputSchema: {
      type: "object",
      properties: {
        leadId: { type: "number", description: "The unique ID of the lead to analyze" }
      },
      required: ["leadId"]
    }
  },
  {
    name: "get_top_improving_students",
    description: "Identify top 5 students showing significant score improvement and upward trajectory across the last 3 tests with subject breakdown",
    inputSchema: {
      type: "object",
      properties: {
        branchId: { type: "number", description: "Optional branch ID to filter by center" },
        limit: { type: "number", description: "Number of top students to return (default 5)" }
      }
    }
  },
  {
    name: "get_struggling_students",
    description: "Identify students experiencing score declines, persistent weak areas, or issues across the last 3 tests requiring remedial intervention",
    inputSchema: {
      type: "object",
      properties: {
        branchId: { type: "number", description: "Optional branch ID to filter by center" },
        limit: { type: "number", description: "Number of students to return (default 5)" }
      }
    }
  },
  {
    name: "get_student_test_diagnostic",
    description: "Generate comprehensive 360° academic performance diagnostic for a single student across last 3 tests (strengths, weaknesses, improving areas, declining/stagnant areas, and action plan)",
    inputSchema: {
      type: "object",
      properties: {
        studentName: { type: "string", description: "Full or partial name of the student" }
      },
      required: ["studentName"]
    }
  },
  {
    name: "query_leads_custom_sql",
    description: "Execute safe, read-only SQL SELECT queries against the database for custom cohort discovery, slicing, and reporting",
    inputSchema: {
      type: "object",
      properties: {
        sql: { type: "string", description: "Read-only SQL SELECT statement (e.g. 'SELECT status, count(*) FROM leads GROUP BY status')" }
      },
      required: ["sql"]
    }
  }
];

// Dispatch JSON-RPC tool execution
async function executeTool(name: string, args: any) {
  switch (name) {
    case "list_leads":
      return await listLeadsHandler(args || {});
    case "get_lead_details":
      return await getLeadDetailsHandler(args);
    case "get_lead_interactions":
      return await getLeadInteractionsHandler(args);
    case "get_branch_analytics":
      return await getBranchAnalyticsHandler(args || {});
    case "get_delayed_followups":
      return await getDelayedFollowupsHandler(args || {});
    case "analyze_lead_nba":
      return await analyzeLeadNbaHandler(args);
    case "get_top_improving_students":
      return await getTopImprovingStudentsHandler(args || {});
    case "get_struggling_students":
      return await getStrugglingStudentsHandler(args || {});
    case "get_student_test_diagnostic":
      return await getStudentTestDiagnosticHandler(args);
    case "query_leads_custom_sql":
      return await queryLeadsCustomSqlHandler(args);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// Process a single JSON-RPC request
async function handleJsonRpc(req: any) {
  const { id, method, params } = req;

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: {
          tools: { listChanged: false },
          logging: {}
        },
        serverInfo: {
          name: "multi-center-lead-management-gcp",
          version: "1.0.0"
        }
      }
    };
  }

  if (method === "notifications/initialized" || method === "initialized") {
    return null; // Notifications don't require a return object
  }

  if (method === "ping") {
    return {
      jsonrpc: "2.0",
      id,
      result: {}
    };
  }

  if (method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        tools: MCP_TOOLS
      }
    };
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};

    try {
      const result = await executeTool(toolName, toolArgs);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2)
            }
          ],
          isError: false
        }
      };
    } catch (error: any) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: `Tool Error [${toolName}]: ${error.message}`
            }
          ],
          isError: true
        }
      };
    }
  }

  return {
    jsonrpc: "2.0",
    id,
    error: {
      code: -32601,
      message: `Method not found: ${method}`
    }
  };
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-session-id"
};

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS
  });
}

// GET /api/mcp - Info or SSE stream
export async function GET(request: NextRequest) {
  const accept = request.headers.get("accept") || "";

  // If client requests Server-Sent Events (SSE)
  if (accept.includes("text/event-stream")) {
    const sessionId = crypto.randomUUID();
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      start(controller) {
        // Send initial endpoint event
        const endpointEvent = `event: endpoint\ndata: /api/mcp/messages?sessionId=${sessionId}\n\n`;
        controller.enqueue(encoder.encode(endpointEvent));
      }
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        ...CORS_HEADERS
      }
    });
  }

  // Return server info & available tools
  return NextResponse.json(
    {
      name: "multi-center-lead-management-gcp",
      description: "Cloud-hosted Model Context Protocol (MCP) server for admissions lead analytics",
      status: "online",
      version: "1.0.0",
      endpoints: {
        jsonrpc: "/api/mcp",
        sse: "/api/mcp",
        messages: "/api/mcp/messages"
      },
      tools_available: MCP_TOOLS.map(t => ({ name: t.name, description: t.description }))
    },
    { headers: CORS_HEADERS }
  );
}

// POST /api/mcp - JSON-RPC Message Handler
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (Array.isArray(body)) {
      const responses = (await Promise.all(body.map(handleJsonRpc))).filter(Boolean);
      return NextResponse.json(responses, { headers: CORS_HEADERS });
    }

    const response = await handleJsonRpc(body);
    if (!response) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    return NextResponse.json(response, { headers: CORS_HEADERS });
  } catch (error: any) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32700,
          message: `Parse error: ${error.message}`
        }
      },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}
