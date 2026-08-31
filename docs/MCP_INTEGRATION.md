# Model Context Protocol (MCP) Integration & AI Analytical Q&A Guide

This guide documents the **Model Context Protocol (MCP) Server** for the Multi-Center Lead Management platform, enabling LLMs (such as **Gemini, Claude, Cursor, Antigravity**, and autonomous agents) to connect directly to your live admissions database, query lead records, analyze call histories, and generate predictive recommendations.

---

## 1. Quick Start: Connecting LLMs to MCP

### Option A: Claude Desktop
Add this to your `claude_desktop_config.json`:
- **Windows:** `%APPDATA%\Claude\claude_desktop_config.json`
- **macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "lead-management": {
      "command": "npx",
      "args": [
        "tsx",
        "--env-file=c:/dev/vercel-leads/lead-processing-agent/.env",
        "c:/dev/vercel-leads/lead-processing-agent/mcp-server/index.ts"
      ]
    }
  }
}
```

### Option B: Cursor / Claude Code / Antigravity
The workspace configuration is automatically loaded from [.mcp.json](file:///c:/dev/vercel-leads/lead-processing-agent/.mcp.json) or [mcp_config.json](file:///c:/dev/vercel-leads/lead-processing-agent/mcp_config.json).

### Option C: Manual CLI Execution
```powershell
npm run mcp
```

---

## 2. Exposed MCP Tools

| Tool Name | Parameters | Purpose |
| :--- | :--- | :--- |
| `list_leads` | `branchId?`, `status?`, `search?`, `limit?` | Filter and discover leads across centers with search and status filters. |
| `get_lead_details` | `leadId` (number) | Retrieve full 360° lead dossier: student, parent, school profile, assigned counselor, and full timeline. |
| `get_lead_interactions` | `leadId` (number) | Chronological call notes, connected status, interest levels, and remarks. |
| `get_branch_analytics` | `branchId?` (number) | High-level funnel metrics, status distribution, and overdue count per center. |
| `get_delayed_followups` | `branchId?`, `limit?` | Identifies high-risk overdue leads sorted by days overdue. |
| `analyze_lead_nba` | `leadId` (number) | Evaluates Next Best Action, counselor talking points, and conversion propensity. |
| `query_leads_custom_sql`| `sql` (string) | Safe read-only `SELECT` queries for cohort slicing and dynamic metric computation. |

---

## 3. Comprehensive List of Questions & Answers (LLM Capabilities)

When connected to this MCP server, LLMs (Gemini / Claude) can answer the following analytical questions:

### Category 1: Pipeline & Center Performance
#### **Q1: "What is the admissions pipeline health across all our centers?"**
* **How LLM Answers:** Calls `get_branch_analytics()`.
* **Sample Output:**
  > *"Across all centers, you currently have 420 active leads: 120 in 'new', 180 'in progress', 75 'admitted', and 45 'closed'. Suncity center leads in conversion rate with 28% admissions, while Shaikpet has 18 overdue follow-ups requiring counselor attention."*

#### **Q2: "Which center has the highest drop-off rate and why?"**
* **How LLM Answers:** Calls `query_leads_custom_sql("SELECT b.name, l.status, count(*) FROM leads l JOIN branches b ON b.id=l.branch_id GROUP BY 1, 2")` followed by examining `not_interested_reason` from interactions.
* **Sample Output:**
  > *"Madhapur center has the highest drop-off (32% closed). Analysis of interaction notes reveals that 65% of closed leads cited distance/commute time, while 25% cited fee structure compared to nearby CBSE alternatives."*

---

### Category 2: Counselor Follow-up & Churn Risk
#### **Q3: "Which leads are overdue for follow-up and at severe risk of drop-off?"**
* **How LLM Answers:** Calls `get_delayed_followups({ limit: 10 })`.
* **Sample Output:**
  > *"There are 8 leads overdue by more than 5 days. Top risk: **Rahul Sharma** (overdue by 7 days, parent showed high interest in MPC curriculum). Recommended immediate intervention: Assign to senior counselor and trigger a WhatsApp program overview."*

#### **Q4: "Who are the top-performing counselors and who needs support?"**
* **How LLM Answers:** Calls `query_leads_custom_sql("SELECT u.name, COUNT(CASE WHEN l.status='admitted' THEN 1 END) as admitted, COUNT(*) as total_assigned FROM leads l JOIN users u ON u.id = l.assigned_user_id GROUP BY u.name")`.
* **Sample Output:**
  > *"Counselor Priya has the highest conversion efficiency (24 admissions from 60 assigned leads = 40% conversion). Staff Member Arjun has 35 leads in progress with 14 delayed follow-ups; redistributing 10 leads will help prevent student drop-off."*

---

### Category 3: Lead 360° & Next Best Action (NBA)
#### **Q5: "Provide a complete briefing and recommended talking points for calling Lead ID 12."**
* **How LLM Answers:** Calls `analyze_lead_nba({ leadId: 12 })` and `get_lead_details({ leadId: 12 })`.
* **Sample Output:**
  > **Student Briefing: Ananya Bose**
  > - **School:** Delhi Public School (CBSE, High Affordability Segment)
  > - **Last Call:** Parent inquired about integrated JEE coaching + laboratory facilities.
  > - **Interest Level:** High | Call Level: L2
  > - **Recommended Action:** Offer a guided campus tour and 1-on-1 faculty counseling.
  > - **Suggested Talking Points:**
  >   1. *"Highlight our past year's top percentile rankers in JEE Advanced."*
  >   2. *"Mention modern physics & chemistry lab access for practical experiments."*

#### **Q6: "Why did Lead ID 45 mark 'not interested' in the last interaction?"**
* **How LLM Answers:** Calls `get_lead_interactions({ leadId: 45 })`.
* **Sample Output:**
  > *"During the call on 2026-08-28, the parent noted that the student chose a state board curriculum school closer to their residence due to daily bus commute constraints."*

---

### Category 4: Feeder School & Demographics Insights
#### **Q7: "Which feeder schools have the highest admission conversion propensity?"**
* **How LLM Answers:** Calls `query_leads_custom_sql("SELECT s.name, s.category, s.affordability_segment, count(case when l.status='admitted' then 1 end) as admissions, count(*) as total_leads FROM leads l JOIN schools s ON s.id=l.school_id GROUP BY s.name, s.category, s.affordability_segment ORDER BY admissions DESC")`.
* **Sample Output:**
  > *"Top feeder schools: **Oakridge International** (52% admission rate, Tier-1 affordability) and **Delhi Public School** (44% admission rate). Recommendation: Prioritize marketing outreach and scholarship seminars at these top 5 feeder institutions."*

---

## 4. Connecting Directly from Google Gemini

### Method 1: Autonomous Node.js / TypeScript Agent
Run the bundled Gemini Agent script:
```powershell
npm run gemini:agent -- "Who are the top 3 improving students and what are their strengths?"
```

### Method 2: Python Client with `google-genai` & MCP JSON-RPC
```python
import json
import requests
from google import genai
from google.genai import types

MCP_URL = "https://leads-358304972161.asia-south1.run.app/api/mcp"

# 1. Fetch active tool definitions from MCP
tools_res = requests.post(MCP_URL, json={"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}})
mcp_tools = tools_res.json()["result"]["tools"]

# 2. Convert MCP tools to Gemini function declarations
function_declarations = [
    types.FunctionDeclaration(
        name=t["name"],
        description=t["description"],
        parameters=t["inputSchema"]
    ) for t in mcp_tools
]

client = genai.Client()
chat = client.chats.create(
    model="gemini-1.5-flash",
    config=types.GenerateContentConfig(tools=[types.Tool(function_declarations=function_declarations)])
)

# 3. Ask question
prompt = "Who are our top improving students across the last 3 tests?"
response = chat.send_message(prompt)

# 4. Handle Function Calling Loop
if response.function_calls:
    for call in response.function_calls:
        # Execute tool via MCP
        tool_payload = {"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": call.name, "arguments": call.args}}
        tool_res = requests.post(MCP_URL, json=tool_payload).json()
        tool_output = json.loads(tool_res["result"]["content"][0]["text"])

        # Send tool response back to Gemini
        final_answer = chat.send_message(
            types.Part.from_function_response(name=call.name, response={"result": tool_output})
        )
        print(final_answer.text)
```

