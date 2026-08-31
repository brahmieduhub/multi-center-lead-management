import { getPool, hasPostgres, listBranches, getUserByEmail, listLeads, listStudentAssessments } from "../lib/db";
import { authenticateUser, createPasswordHash, createSessionForUser, getSessionUser, hashToken } from "../lib/auth";

const CLOUD_RUN_URL = process.env.CLOUD_RUN_URL || "https://leads-358304972161.asia-south1.run.app";

type TestResult = {
  name: string;
  passed: boolean;
  message: string;
  durationMs: number;
};

const results: TestResult[] = [];

async function runStep(name: string, fn: () => Promise<string | void>) {
  const start = Date.now();
  process.stdout.write(`  ⏳ ${name}... `);
  try {
    const msg = await fn();
    const durationMs = Date.now() - start;
    results.push({ name, passed: true, message: msg || "OK", durationMs });
    console.log(`✅ PASSED (${durationMs}ms)`);
    if (msg) console.log(`     └─ ${msg}`);
  } catch (error: any) {
    const durationMs = Date.now() - start;
    results.push({ name, passed: false, message: error.message, durationMs });
    console.log(`❌ FAILED (${durationMs}ms)`);
    console.log(`     └─ Error: ${error.message}`);
  }
}

async function validateSetup() {
  console.log("\n================================================================================");
  console.log(" 🔍 SYSTEM & CLOUD SETUP VALIDATION SUITE");
  console.log("================================================================================\n");

  // --- SECTION 1: Database & Schema ---
  console.log("📂 [1/4] Database & Connection Health");
  
  await runStep("CockroachDB / PostgreSQL Connection", async () => {
    if (!hasPostgres()) {
      throw new Error("No database URL configured (POSTGRES_URL or DATABASE_URL missing).");
    }
    const pool = getPool();
    if (!pool) throw new Error("Could not initialize connection pool.");
    const res = await pool.query("SELECT current_database(), version()");
    return `Connected to DB: "${res.rows[0].current_database}"`;
  });

  await runStep("Schema & Tables Verification", async () => {
    const pool = getPool();
    if (!pool) throw new Error("Pool unavailable");
    const res = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
    `);
    const tables = res.rows.map(r => r.table_name);
    const required = [
      "branches", "schools", "users", "user_branches", 
      "user_sessions", "leads", "lead_interactions", 
      "call_lists", "student_assessments"
    ];
    const missing = required.filter(t => !tables.includes(t));
    if (missing.length > 0) {
      throw new Error(`Missing required tables: ${missing.join(", ")}`);
    }
    return `All ${required.length} required tables verified (${tables.length} total found)`;
  });

  // --- SECTION 2: Auth & Role Security ---
  console.log("\n🔐 [2/4] Authentication & Multi-Branch Security");

  await runStep("Super Admin User Verification", async () => {
    const admin = await getUserByEmail("admin@brahmieduhub.in");
    if (!admin) {
      throw new Error("Super admin account (admin@brahmieduhub.in) does not exist.");
    }
    if (admin.role !== "super_admin") {
      throw new Error(`Expected role super_admin, got: ${admin.role}`);
    }
    return `Admin verified: ID ${admin.id}, Role: ${admin.role}`;
  });

  await runStep("Password Verification & Authentication", async () => {
    const user = await authenticateUser("admin@brahmieduhub.in", "admin123");
    if (!user) {
      throw new Error("Password authentication failed for admin@brahmieduhub.in");
    }
    return `Authentication verified successfully for ${user.email}`;
  });

  await runStep("Branch Configuration & Isolation", async () => {
    const branches = await listBranches();
    if (branches.length === 0) {
      throw new Error("No branches configured in the database.");
    }
    return `Found ${branches.length} branch(es): ${branches.map(b => `${b.name} (${b.code})`).join(", ")}`;
  });

  // --- SECTION 3: Data & Assessments ---
  console.log("\n📊 [3/4] Academic Assessments & Leads Data");

  await runStep("Student Academic Assessment Records", async () => {
    const assessments = await listStudentAssessments();
    if (assessments.length === 0) {
      throw new Error("No student assessments found. Run seeding or create test records.");
    }
    const studentNames = Array.from(new Set(assessments.map(a => a.studentName)));
    return `Verified ${assessments.length} assessment records across ${studentNames.length} students`;
  });

  await runStep("CRM Leads Query Engine", async () => {
    const leads = await listLeads();
    return `Leads query engine operational (${leads.length} lead(s) found)`;
  });

  // --- SECTION 4: Cloud Run & MCP API Endpoints ---
  console.log("\n☁️ [4/4] Live Cloud Run & MCP Protocol Endpoints");

  await runStep(`Cloud Run Service Health (${CLOUD_RUN_URL})`, async () => {
    const res = await fetch(CLOUD_RUN_URL, { method: "HEAD" });
    if (!res.ok && res.status !== 307 && res.status !== 308) {
      throw new Error(`Cloud Run HTTP status ${res.status}`);
    }
    return `Cloud Run HTTP ${res.status} OK`;
  });

  await runStep("Cloud Run MCP Endpoint (/api/mcp)", async () => {
    const res = await fetch(`${CLOUD_RUN_URL}/api/mcp`);
    if (!res.ok) throw new Error(`MCP GET returned status ${res.status}`);
    const json = await res.json();
    if (json.status !== "online" || !Array.isArray(json.tools_available)) {
      throw new Error("Invalid MCP response payload");
    }
    return `MCP Server online with ${json.tools_available.length} active tools`;
  });

  await runStep("Cloud Run MCP JSON-RPC Tool Execution (get_top_improving_students)", async () => {
    const res = await fetch(`${CLOUD_RUN_URL}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "get_top_improving_students",
          arguments: { limit: 2 }
        }
      })
    });
    if (!res.ok) throw new Error(`JSON-RPC call failed with status ${res.status}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    const parsed = JSON.parse(data.result.content[0].text);
    return `Tool executed: ${parsed.top_students?.length || 0} top improving student(s) returned`;
  });

  await runStep("Cloud Run MCP JSON-RPC Tool Execution (get_student_test_diagnostic)", async () => {
    const res = await fetch(`${CLOUD_RUN_URL}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "get_student_test_diagnostic",
          arguments: { studentName: "Aarav Sharma" }
        }
      })
    });
    if (!res.ok) throw new Error(`Diagnostic tool call failed with status ${res.status}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    const parsed = JSON.parse(data.result.content[0].text);
    return `360° Diagnostic computed: Trajectory ${parsed.overall_performance_summary?.net_trajectory}`;
  });

  // --- SUMMARY ---
  console.log("\n================================================================================");
  const total = results.length;
  const passed = results.filter(r => r.passed).length;
  const failed = total - passed;

  if (failed === 0) {
    console.log(`🎉 ALL ${total}/${total} VALIDATION CHECKS PASSED SUCCESSFULLY!`);
    console.log("   The system, database, authentication, and Cloud MCP APIs are 100% operational.");
  } else {
    console.log(`⚠️ ${failed}/${total} CHECKS FAILED.`);
  }
  console.log("================================================================================\n");

  process.exit(failed === 0 ? 0 : 1);
}

validateSetup().catch(err => {
  console.error("Fatal validation runner error:", err);
  process.exit(1);
});
