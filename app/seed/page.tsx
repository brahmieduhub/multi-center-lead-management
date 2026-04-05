"use client";

import { useState } from "react";

export default function SeedPage() {
  const [status, setStatus] = useState<string>("");
  const [loading, setLoading] = useState(false);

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
    <div style={{ padding: "2rem", maxWidth: "600px", margin: "0 auto" }}>
      <h1>Local Development - Seed Data</h1>
      <p style={{ color: "#666", marginBottom: "1rem" }}>
        This page is for local development only. It creates sample data for testing.
      </p>

      <div style={{ display: "flex", gap: "1rem", marginBottom: "2rem" }}>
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

      <div style={{ marginTop: "2rem", padding: "1rem", background: "#fff3cd", borderRadius: "4px" }}>
        <h3>Sample Data Includes:</h3>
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
