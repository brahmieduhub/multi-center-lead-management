/**
 * Gemini + Cloud Run MCP Integration Example
 * 
 * This script connects Google Gemini (Gemini 1.5 Pro / Flash) to your
 * Cloud Run hosted MCP server so Gemini can autonomously query lead data,
 * run student test diagnostics, and answer complex questions.
 * 
 * Usage:
 *   npx tsx --env-file=.env examples/gemini-mcp-agent.ts "Who are our top 3 improving students and why?"
 */

const MCP_BASE_URL = process.env.CLOUD_RUN_URL || "https://leads-358304972161.asia-south1.run.app";

// 1. Fetch available tools from the MCP server
async function fetchMcpTools() {
  const res = await fetch(`${MCP_BASE_URL}/api/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {}
    })
  });
  const data = await res.json();
  return data.result.tools;
}

// 2. Call a specific MCP tool via JSON-RPC
async function callMcpTool(name: string, args: Record<string, any>) {
  console.log(`\n  ⚡ [MCP Tool Call] Invoking: ${name}(${JSON.stringify(args)})`);
  const res = await fetch(`${MCP_BASE_URL}/api/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name, arguments: args }
    })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.result.content[0].text;
}

// 3. Main Agent Execution
async function runGeminiAgent(userPrompt: string) {
  console.log("================================================================================");
  console.log(" 🤖 GEMINI + CLOUD RUN MCP AGENT");
  console.log("================================================================================");
  console.log(`\nUser Question: "${userPrompt}"\n`);

  console.log("1. Discovering MCP tools from Cloud Run...");
  const mcpTools = await fetchMcpTools();
  console.log(`   Found ${mcpTools.length} active MCP tools: ${mcpTools.map((t: any) => t.name).join(", ")}`);

  // Convert MCP tool schemas to Gemini Function Declarations
  const functionDeclarations = mcpTools.map((tool: any) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.inputSchema
  }));

  console.log("\n2. Initializing Gemini with MCP tool definitions...");
  const { getGenerativeModel } = await import("../lib/vertex-ai");
  const model = await getGenerativeModel("gemini-1.5-flash");

  // Multi-turn chat session with function calling
  let contents: any[] = [
    {
      role: "user",
      parts: [{ text: userPrompt }]
    }
  ];

  console.log("3. Sending prompt to Gemini with function calling enabled...");
  
  // First turn: Gemini decides whether to call an MCP tool
  const response = await model.generateContent({
    contents,
    tools: [{ functionDeclarations }]
  } as any);

  const candidate = response.response.candidates?.[0];
  const functionCalls = candidate?.content?.parts?.filter((p: any) => p.functionCall);

  if (functionCalls && functionCalls.length > 0) {
    for (const part of functionCalls) {
      const call = (part as any).functionCall;
      const toolName = call.name;
      const toolArgs = call.args || {};

      // Execute tool via MCP
      const toolResultText = await callMcpTool(toolName, toolArgs);

      // Append assistant's function call turn
      contents.push(candidate!.content);

      // Append function response turn
      contents.push({
        role: "function",
        parts: [
          {
            functionResponse: {
              name: toolName,
              response: { result: JSON.parse(toolResultText) }
            }
          }
        ]
      });
    }

    console.log("\n4. Gemini synthesizing final analytical answer...");
    const finalResponse = await model.generateContent({
      contents,
      tools: [{ functionDeclarations }]
    } as any);

    const finalText = finalResponse.response.candidates?.[0]?.content?.parts?.[0]?.text;
    console.log("\n================================================================================");
    console.log(" 💡 GEMINI ANSWER:");
    console.log("================================================================================\n");
    console.log(finalText);
  } else {
    const text = candidate?.content?.parts?.[0]?.text;
    console.log("\nGemini direct response:\n", text);
  }
}

const promptArg = process.argv.slice(2).join(" ") || "Who are the top 3 improving students across the last 3 tests?";
runGeminiAgent(promptArg).then(() => process.exit(0)).catch(e => {
  console.error("Agent error:", e);
  process.exit(1);
});
