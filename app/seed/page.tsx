"use client";

import { useState } from "react";

export default function SeedPage() {
  const [status, setStatus] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const runMigration = async () => {
    if (!confirm("This will run the branch migration. Continue?")) {
      return;
    }

    setLoading(true);
    setStatus("Running branch migration...");

    try {
      const response = await fetch("/api/seed/migrate-branches", { method: "POST" });
      const result = await response.json();
      
      if (response.ok) {
        setStatus(result.message || "✅ Migration completed!");
      } else {
        setStatus(`❌ Error: ${result.error || "Unknown error"}\n${result.detail || ""}`);
      }
    } catch (err: any) {
      setStatus(`❌ Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const seedData = async () => {
    setLoading(true);
    setStatus("Starting...");

    try {
      const response = await fetch("/api/seed", { method: "POST" });
      const result = await response.json();
      
      if (response.ok) {
        setStatus(`✅ Success! Created:\n${JSON.stringify(result, null, 2)}`);
      } else {
        setStatus(`❌ Error: ${result.error || "Unknown error"}`);
      }
    } catch (err: any) {
      setStatus(`❌ Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const clearData = async () => {
    if (!confirm("This will delete ALL leads, interactions, schools, and users. Are you sure?")) {
      return;
    }
    
    setLoading(true);
    setStatus("Clearing data...");

    try {
      const response = await fetch("/api/seed/clear", { method: "POST" });
      const result = await response.json();
      
      if (response.ok) {
        setStatus("✅ All data cleared");
      } else {
        setStatus(`❌ Error: ${result.error || "Unknown error"}`);
      }
    } catch (err: any) {
      setStatus(`❌ Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: "2rem", maxWidth: "800px", margin: "0 auto" }}>
      <h1>Database Management</h1>
      <p style={{ color: "#666", marginBottom: "2rem" }}>
        Run migrations and manage development data.
      </p>

      <div style={{ marginBottom: "2rem", padding: "1.5rem", background: "#fff3cd", borderRadius: "8px", border: "2px solid #ffc107" }}>
        <h2 style={{ marginTop: 0, color: "#856404" }}>⚠️ Run Branch Migration First</h2>
        <p style={{ color: "#856404", marginBottom: "1rem" }}>
          <strong>IMPORTANT:</strong> Click this button to add multi-branch support to your database.
          This is a one-time migration that updates your database schema.
        </p>
        <button
          onClick={runMigration}
          disabled={loading}
          style={{
            padding: "1rem 2rem",
            fontSize: "1rem",
            fontWeight: "bold",
            background: loading ? "#ccc" : "#ffc107",
            color: "#000",
            border: "none",
            borderRadius: "4px",
            cursor: loading ? "not-allowed" : "pointer"
          }}
        >
          {loading ? "Running..." : "🔧 Run Branch Migration"}
        </button>
      </div>

      <div style={{ marginBottom: "2rem" }}>
        <h3>Development Tools</h3>
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          <button
            onClick={seedData}
            disabled={loading}
            style={{
              padding: "1rem 2rem",
              fontSize: "1rem",
              background: loading ? "#ccc" : "#0070f3",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: loading ? "not-allowed" : "pointer"
            }}
          >
            {loading ? "Working..." : "Create Sample Data"}
          </button>

          <button
            onClick={clearData}
            disabled={loading}
            style={{
              padding: "1rem 2rem",
              fontSize: "1rem",
              background: loading ? "#ccc" : "#dc3545",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: loading ? "not-allowed" : "pointer"
            }}
          >
            Clear All Data
          </button>
        </div>
      </div>

      {status && (
        <pre
          style={{
            background: "#f5f5f5",
            padding: "1rem",
            borderRadius: "4px",
            overflow: "auto",
            whiteSpace: "pre-wrap"
          }}
        >
          {status}
        </pre>
      )}

      <div style={{ marginTop: "2rem", padding: "1.5rem", background: "#e7f3ff", borderRadius: "8px" }}>
        <h3 style={{ marginTop: 0 }}>ℹ️ What the Migration Does:</h3>
        <ul style={{ lineHeight: "1.8" }}>
          <li>Creates <code>branches</code> table with 3 default branches: Suncity, Shaikpet, Madhapur</li>
          <li>Creates <code>user_branches</code> table for managing user access to branches</li>
          <li>Adds <code>branch_id</code> to leads, schools, and call_lists tables</li>
          <li>Adds <code>current_branch_id</code> to user_sessions for tracking active branch</li>
          <li>Updates all existing users from 'admin' role to 'branch_admin'</li>
          <li>Assigns all existing users to Suncity branch by default</li>
          <li>Sets Suncity as the default branch for all existing data</li>
        </ul>
      </div>

      <div style={{ marginTop: "1rem", padding: "1.5rem", background: "#f8f9fa", borderRadius: "8px" }}>
        <h3 style={{ marginTop: 0 }}>Sample Data Includes:</h3>
        <ul>
          <li><strong>Admin:</strong> admin@test.com / admin123</li>
          <li><strong>Staff:</strong> staff1@test.com, staff2@test.com / password123</li>
          <li><strong>Schools:</strong> 3 sample schools</li>
          <li><strong>Leads:</strong> 20 sample leads with various statuses</li>
        </ul>
      </div>
    </div>
  );
}
