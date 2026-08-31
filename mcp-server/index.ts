import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  listLeadsHandler,
  getLeadDetailsHandler,
  getLeadInteractionsHandler,
  getBranchAnalyticsHandler,
  getDelayedFollowupsHandler,
  analyzeLeadNbaHandler,
  queryLeadsCustomSqlHandler
} from "./tools";

// Initialize MCP Server
const server = new McpServer({
  name: "multi-center-lead-management",
  version: "1.0.0"
});

// Tool 1: list_leads
server.tool(
  "list_leads",
  "List and filter student leads by branch, status, search keyword, or limit",
  {
    branchId: z.number().optional().describe("Optional branch/center ID to filter by"),
    status: z.string().optional().describe("Optional lead status (e.g. 'new', 'in progress', 'closed', 'admitted')"),
    search: z.string().optional().describe("Optional search term matching student name, parent name, or phone"),
    limit: z.number().optional().default(50).describe("Maximum number of leads to return (default 50)")
  },
  async (args) => {
    try {
      const result = await listLeadsHandler(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: "text", text: `Error listing leads: ${error.message}` }]
      };
    }
  }
);

// Tool 2: get_lead_details
server.tool(
  "get_lead_details",
  "Retrieve comprehensive details for a specific lead, including parent info, school profile, assigned staff, and interaction timeline",
  {
    leadId: z.number().describe("The unique ID of the lead")
  },
  async (args) => {
    try {
      const result = await getLeadDetailsHandler(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: "text", text: `Error getting lead details: ${error.message}` }]
      };
    }
  }
);

// Tool 3: get_lead_interactions
server.tool(
  "get_lead_interactions",
  "Get the full chronological conversation and call interaction history for a student lead",
  {
    leadId: z.number().describe("The unique ID of the lead")
  },
  async (args) => {
    try {
      const result = await getLeadInteractionsHandler(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: "text", text: `Error getting interactions: ${error.message}` }]
      };
    }
  }
);

// Tool 4: get_branch_analytics
server.tool(
  "get_branch_analytics",
  "Get high-level pipeline analytics, conversion stage distribution, and overdue counts across all centers or for a specific branch",
  {
    branchId: z.number().optional().describe("Optional branch ID to filter analytics for a single center")
  },
  async (args) => {
    try {
      const result = await getBranchAnalyticsHandler(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: "text", text: `Error getting branch analytics: ${error.message}` }]
      };
    }
  }
);

// Tool 5: get_delayed_followups
server.tool(
  "get_delayed_followups",
  "Fetch leads with overdue follow-up dates, sorted by days overdue, to evaluate drop-off risks and counselor intervention needs",
  {
    branchId: z.number().optional().describe("Optional branch ID to filter by center"),
    limit: z.number().optional().default(25).describe("Maximum number of overdue leads to return (default 25)")
  },
  async (args) => {
    try {
      const result = await getDelayedFollowupsHandler(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: "text", text: `Error getting delayed followups: ${error.message}` }]
      };
    }
  }
);

// Tool 6: analyze_lead_nba
server.tool(
  "analyze_lead_nba",
  "Run AI Next Best Action and admissions counseling analysis for a lead based on interaction history and school context",
  {
    leadId: z.number().describe("The unique ID of the lead to analyze")
  },
  async (args) => {
    try {
      const result = await analyzeLeadNbaHandler(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: "text", text: `Error analyzing Next Best Action: ${error.message}` }]
      };
    }
  }
);

// Tool 7: get_top_improving_students
server.tool(
  "get_top_improving_students",
  "Identify top 5 students showing significant score improvement and upward trajectory across the last 3 tests with subject breakdown",
  {
    branchId: z.number().optional().describe("Optional branch ID to filter by center"),
    limit: z.number().optional().default(5).describe("Number of top students to return (default 5)")
  },
  async (args) => {
    try {
      const { getTopImprovingStudentsHandler } = await import("./tools");
      const result = await getTopImprovingStudentsHandler(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: "text", text: `Error getting top improving students: ${error.message}` }]
      };
    }
  }
);

// Tool 8: get_struggling_students
server.tool(
  "get_struggling_students",
  "Identify students experiencing score declines, persistent weak areas, or issues across the last 3 tests requiring remedial intervention",
  {
    branchId: z.number().optional().describe("Optional branch ID to filter by center"),
    limit: z.number().optional().default(5).describe("Number of students to return (default 5)")
  },
  async (args) => {
    try {
      const { getStrugglingStudentsHandler } = await import("./tools");
      const result = await getStrugglingStudentsHandler(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: "text", text: `Error getting struggling students: ${error.message}` }]
      };
    }
  }
);

// Tool 9: get_student_test_diagnostic
server.tool(
  "get_student_test_diagnostic",
  "Generate comprehensive 360° academic performance diagnostic for a single student across last 3 tests (strengths, weaknesses, improving areas, declining/stagnant areas, and action plan)",
  {
    studentName: z.string().describe("Full or partial name of the student")
  },
  async (args) => {
    try {
      const { getStudentTestDiagnosticHandler } = await import("./tools");
      const result = await getStudentTestDiagnosticHandler(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: "text", text: `Error generating student test diagnostic: ${error.message}` }]
      };
    }
  }
);

// Tool 10: query_leads_custom_sql
server.tool(
  "query_leads_custom_sql",
  "Execute safe, read-only SQL SELECT queries against CockroachDB for custom data analysis, cohort discovery, and metric computation",
  {
    sql: z.string().describe("Read-only SQL SELECT statement (e.g. 'SELECT status, count(*) FROM leads GROUP BY status')")
  },
  async (args) => {
    try {
      const result = await queryLeadsCustomSqlHandler(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: "text", text: `SQL Query Error: ${error.message}` }]
      };
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[MCP] Multi-Center Lead Management MCP Server running on stdio.");
}

main().catch((error) => {
  console.error("[MCP] Fatal Server Error:", error);
  process.exit(1);
});
