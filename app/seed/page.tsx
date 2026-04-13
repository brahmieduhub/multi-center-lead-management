"use client";

import { useState } from "react";

const CREDENTIALS = [
  { role: "super_admin",   email: "superadmin@test.com",      password: "admin123",  branch: "All branches" },
  { role: "branch_admin",  email: "admin.suncity@test.com",   password: "admin123",  branch: "Suncity" },
  { role: "branch_admin",  email: "admin.shaikpet@test.com",  password: "admin123",  branch: "Shaikpet" },
  { role: "branch_admin",  email: "admin.madhapur@test.com",  password: "admin123",  branch: "Madhapur" },
  { role: "staff",         email: "staff1.suncity@test.com",  password: "staff123",  branch: "Suncity" },
  { role: "staff",         email: "staff2.suncity@test.com",  password: "staff123",  branch: "Suncity" },
  { role: "staff",         email: "staff1.shaikpet@test.com", password: "staff123",  branch: "Shaikpet" },
  { role: "staff",         email: "staff2.shaikpet@test.com", password: "staff123",  branch: "Shaikpet" },
  { role: "staff",         email: "staff1.madhapur@test.com", password: "staff123",  branch: "Madhapur" },
  { role: "staff",         email: "staff2.madhapur@test.com", password: "staff123",  branch: "Madhapur" },
];

const ROLE_COLORS: Record<string, string> = {
  super_admin:  "#7c3aed",
  branch_admin: "#0369a1",
  staff:        "#15803d",
};

const ROLE_BG: Record<string, string> = {
  super_admin:  "#f5f3ff",
  branch_admin: "#e0f2fe",
  staff:        "#dcfce7",
};

export default function SeedPage() {
  const [status, setStatus]   = useState<string>("");
  const [log, setLog]         = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const runMigration = async () => {
    if (!confirm("Run the branch migration (one-time setup)?")) return;
    setLoading(true);
    setStatus("Running branch migration…");
    setLog([]);
    try {
      const res    = await fetch("/api/seed/migrate-branches", { method: "POST" });
      const result = await res.json();
      setStatus(res.ok ? "✅ Migration completed!" : `❌ ${result.error || "Unknown error"}`);
      if (result.results) setLog(result.results);
    } catch (err: any) {
      setStatus(`❌ ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const seedData = async () => {
    if (!confirm("This will create sample users, schools and leads. Continue?")) return;
    setLoading(true);
    setStatus("Seeding…");
    setLog([]);
    try {
      const res    = await fetch("/api/seed", { method: "POST" });
      const result = await res.json();
      if (res.ok) {
        setStatus(result.message ?? "✅ Done");
        setLog(result.log ?? []);
      } else {
        setStatus(`❌ ${result.error || "Unknown error"}`);
      }
    } catch (err: any) {
      setStatus(`❌ ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const clearData = async () => {
    if (!confirm("Delete ALL leads, interactions, schools, users and branches?")) return;
    setLoading(true);
    setStatus("Clearing…");
    setLog([]);
    try {
      const res = await fetch("/api/seed/clear", { method: "POST" });
      const result = await res.json();
      setStatus(res.ok ? "✅ All data cleared" : `❌ ${result.error || "Unknown error"}`);
    } catch (err: any) {
      setStatus(`❌ ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 860, margin: "0 auto", padding: "2rem", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ marginBottom: 4 }}>Database Management</h1>
      <p style={{ color: "#6b7280", marginBottom: "2rem" }}>
        Run migrations and seed development data.
      </p>

      {/* Migration warning */}
      <div style={{ marginBottom: "1.5rem", padding: "1.25rem", background: "#fffbeb", borderRadius: 10, border: "1.5px solid #fbbf24" }}>
        <h3 style={{ marginTop: 0, color: "#92400e" }}>⚠️ Step 1 — Run Branch Migration</h3>
        <p style={{ color: "#92400e", marginBottom: "1rem", fontSize: 14 }}>
          One-time setup: adds multi-branch support to your database schema.
        </p>
        <button onClick={runMigration} disabled={loading}
          style={{ padding: "0.75rem 1.5rem", fontWeight: 700, background: loading ? "#d1d5db" : "#fbbf24", border: "none", borderRadius: 6, cursor: loading ? "not-allowed" : "pointer" }}>
          {loading ? "Running…" : "🔧 Run Branch Migration"}
        </button>
      </div>

      {/* Action buttons */}
      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", marginBottom: "1.5rem" }}>
        <button onClick={seedData} disabled={loading}
          style={{ padding: "0.75rem 1.5rem", fontWeight: 600, background: loading ? "#d1d5db" : "#2563eb", color: "white", border: "none", borderRadius: 6, cursor: loading ? "not-allowed" : "pointer" }}>
          {loading ? "Working…" : "🌱 Create Sample Data"}
        </button>
        <button onClick={clearData} disabled={loading}
          style={{ padding: "0.75rem 1.5rem", fontWeight: 600, background: loading ? "#d1d5db" : "#ef4444", color: "white", border: "none", borderRadius: 6, cursor: loading ? "not-allowed" : "pointer" }}>
          🗑 Clear All Data
        </button>
      </div>

      {/* Status + log */}
      {(status || log.length > 0) && (
        <div style={{ marginBottom: "1.5rem", padding: "1rem", background: "#f8fafc", borderRadius: 8, border: "1px solid #e2e8f0" }}>
          {status && <div style={{ fontWeight: 600, marginBottom: log.length ? 8 : 0 }}>{status}</div>}
          {log.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: "1.25rem", fontSize: 13, color: "#374151", lineHeight: 1.8 }}>
              {log.map((line, i) => <li key={i}>{line}</li>)}
            </ul>
          )}
        </div>
      )}

      {/* Credentials table */}
      <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden", marginBottom: "1.5rem" }}>
        <div style={{ padding: "1rem 1.25rem", borderBottom: "1px solid #e5e7eb", fontWeight: 700, fontSize: 15 }}>
          Sample Login Credentials
        </div>
        <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "#f8fafc" }}>
              {["Role", "Email", "Password", "Branch"].map(h => (
                <th key={h} style={{ textAlign: "left", padding: "10px 14px", fontWeight: 600, color: "#6b7280", borderBottom: "1px solid #e5e7eb" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CREDENTIALS.map((c, i) => (
              <tr key={i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                <td style={{ padding: "10px 14px" }}>
                  <span style={{
                    display: "inline-block", padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 700,
                    background: ROLE_BG[c.role], color: ROLE_COLORS[c.role]
                  }}>
                    {c.role}
                  </span>
                </td>
                <td style={{ padding: "10px 14px", fontFamily: "monospace", color: "#1f2937" }}>{c.email}</td>
                <td style={{ padding: "10px 14px", fontFamily: "monospace", color: "#6b7280" }}>{c.password}</td>
                <td style={{ padding: "10px 14px", color: "#374151" }}>{c.branch}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* What gets created */}
      <div style={{ padding: "1.25rem", background: "#f0fdf4", borderRadius: 10, border: "1px solid #bbf7d0", fontSize: 14 }}>
        <h3 style={{ marginTop: 0, color: "#166534" }}>What the seed creates</h3>
        <ul style={{ lineHeight: 2, marginBottom: 0 }}>
          <li><strong>3 branches</strong> — Suncity, Shaikpet, Madhapur</li>
          <li><strong>1 super_admin</strong> — sees all branches, no branch restriction</li>
          <li><strong>3 branch_admins</strong> — one per branch, scoped to their branch only</li>
          <li><strong>6 staff (counsellors)</strong> — 2 per branch, scoped to their branch only</li>
          <li><strong>9 schools</strong> — 3 per branch</li>
          <li><strong>24 leads</strong> — 8 per branch, mix of statuses, some with overdue follow-ups</li>
        </ul>
      </div>
    </div>
  );
}
