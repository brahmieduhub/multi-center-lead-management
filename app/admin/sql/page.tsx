"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";

type SqlResult = {
  command: string;
  rowCount: number;
  fields: string[];
  rows: Record<string, unknown>[];
};

type SavedQuery = {
  id: number;
  name: string;
  sql: string;
  createdAt: string;
  updatedAt: string;
};

const DEFAULT_SQL = "SELECT * FROM lead_interactions ORDER BY created_at DESC";

export default function AdminSqlPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [sql, setSql] = useState(DEFAULT_SQL);
  const [alias, setAlias] = useState("");
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>([]);
  const [result, setResult] = useState<SqlResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const runQuery = async (queryText?: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/sql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql: queryText ?? sql })
      });
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Query failed");
      }
      const payload = await readJson<{ data?: SqlResult }>(response);
      setResult(payload?.data ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const loadSavedQueries = async () => {
    const response = await fetch("/api/admin/sql/queries");
    if (!response.ok) {
      return;
    }
    const payload = await readJson<{ data?: SavedQuery[] }>(response);
    setSavedQueries(payload?.data ?? []);
  };

  useEffect(() => {
    const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
    if (!currentUser || !isAdmin) {
      return;
    }
    loadSavedQueries();
  }, [currentUser]);

  const saveQuery = async () => {
    const name = alias.trim();
    if (!name || !sql.trim()) {
      setError("Alias name and SQL are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/sql/queries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, sql })
      });
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to save query");
      }
      await loadSavedQueries();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setSaving(false);
    }
  };

  const deleteQuery = async (id: number) => {
    setDeletingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/sql/queries?id=${id}`, {
        method: "DELETE"
      });
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to delete query");
      }
      await loadSavedQueries();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleSelectSaved = (id: number) => {
    const selected = savedQueries.find((item) => item.id === id);
    if (!selected) {
      return;
    }
    setAlias(selected.name);
    setSql(selected.sql);
    setResult(null);
  };

  const handleReset = () => {
    setSql(DEFAULT_SQL);
    setAlias("");
    setResult(null);
    setError(null);
  };

  const downloadCSV = () => {
    if (!result || result.rows.length === 0) return;

    const headers = result.fields;
    const rows = result.rows.map((row) =>
      headers.map((field) => {
        const value = row[field];
        if (value === null || value === undefined) return "";
        const str = String(value);
        // Escape quotes and wrap in quotes if contains comma or newline
        if (str.includes('"') || str.includes(",") || str.includes("\n")) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      })
    );

    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `sql-results-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="actions spread">
        <div>
          <h1 className="page-title">SQL Console</h1>
          <p className="page-subtitle">Admin-only query runner</p>
        </div>
        <div className="actions">
          <Link className="chip" href="/leads">
            Dashboard
          </Link>
          <Link className="chip" href="/leads">
            Leads
          </Link>
          <Link className="chip" href="/reports/eod">
            EOD Report
          </Link>
          <Link className="chip" href="/reports/delayed-followups">
            Delayed Follow-ups
          </Link>
          <Link className="chip" href="/users">
            Users
          </Link>
        </div>
      </div>

      {!currentUser ? (
        <AuthCard auth={auth} />
      ) : currentUser.role !== "super_admin" && currentUser.role !== "branch_admin" ? (
        <div className="card muted">Admins only.</div>
      ) : (
        <>
          <div className="card">
            <div className="grid grid-2">
              <div>
                <label>Saved queries</label>
                <select
                  value=""
                  onChange={(event) => handleSelectSaved(Number(event.target.value))}
                >
                  <option value="">Select saved query</option>
                  {savedQueries.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label>Alias name</label>
                <input
                  value={alias}
                  onChange={(event) => setAlias(event.target.value)}
                  placeholder="e.g., Today's EOD calls"
                />
              </div>
            </div>
            <label style={{ marginTop: 16 }}>
              SQL (SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP; SELECT max 500 rows)
            </label>
            <textarea
              value={sql}
              onChange={(event) => setSql(event.target.value)}
              rows={8}
              style={{ fontFamily: "monospace" }}
            />
            <div className="actions">
              <button
                className="primary"
                type="button"
                onClick={() => runQuery()}
              >
                Run query
              </button>
              <button
                className="secondary"
                type="button"
                onClick={saveQuery}
                disabled={saving}
              >
                {saving ? "Saving..." : "Save query"}
              </button>
              <button
                className="secondary"
                type="button"
                onClick={handleReset}
              >
                Reset
              </button>
              <button className="secondary" type="button" onClick={auth.handleLogout}>
                Logout
              </button>
            </div>
            {error && <p className="muted">{error}</p>}
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Saved queries</h2>
            {savedQueries.length === 0 ? (
              <p className="muted">No saved queries yet.</p>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Last updated</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {savedQueries.map((item) => (
                      <tr key={item.id}>
                        <td>{item.name}</td>
                        <td>
                          {item.updatedAt
                            ? new Date(item.updatedAt).toLocaleString()
                            : "—"}
                        </td>
                        <td>
                          <div className="actions">
                            <button
                              className="ghost"
                              type="button"
                              onClick={() => {
                                setAlias(item.name);
                                setSql(item.sql);
                                runQuery(item.sql);
                              }}
                            >
                              Run
                            </button>
                            <button
                              className="ghost"
                              type="button"
                              onClick={() => handleSelectSaved(item.id)}
                            >
                              Load
                            </button>
                            <button
                              className="ghost"
                              type="button"
                              onClick={() => deleteQuery(item.id)}
                              disabled={deletingId === item.id}
                            >
                              {deletingId === item.id ? "Deleting..." : "Delete"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            {loading ? (
              <p className="muted">Running query...</p>
            ) : !result ? (
              <p className="muted">No results yet.</p>
            ) : (
              <>
                <div className="actions" style={{ justifyContent: "space-between" }}>
                  <div>
                    <h2 style={{ margin: 0 }}>{result.command || "Result"}</h2>
                    <p className="muted" style={{ marginTop: 4 }}>
                      Rows: {result.rowCount}
                    </p>
                  </div>
                  {result.rows.length > 0 && (
                    <button
                      className="secondary"
                      onClick={downloadCSV}
                    >
                      Download CSV
                    </button>
                  )}
                </div>
                {result.rows.length > 0 ? (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          {result.fields.map((field) => (
                            <th key={field}>{field}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {result.rows.map((row, idx) => (
                          <tr key={idx}>
                            {result.fields.map((field) => (
                              <td key={field}>
                                {String(
                                  row[field] === null || row[field] === undefined
                                    ? "—"
                                    : row[field]
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="muted">No rows returned.</p>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
