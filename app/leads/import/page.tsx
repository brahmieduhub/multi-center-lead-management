"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";
import type { User } from "@/lib/types";

export default function ImportLeadsPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [users, setUsers] = useState<User[]>([]);
  const [importAssignUserId, setImportAssignUserId] = useState<number | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";

  useEffect(() => {
    if (!currentUser || !isAdmin) return;
    fetch("/api/users").then(async (r) => {
      if (r.ok) {
        const p = await readJson<{ data?: User[] }>(r);
        setUsers(p?.data ?? []);
      }
    });
  }, [currentUser]);

  const parseCsv = (text: string): string[][] => {
    const rows: string[][] = [];
    let current = "";
    let inQuotes = false;
    let row: string[] = [];

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const next = text[i + 1];

      if (char === '"' && inQuotes && next === '"') { current += '"'; i++; continue; }
      if (char === '"') { inQuotes = !inQuotes; continue; }
      if (char === "," && !inQuotes) { row.push(current); current = ""; continue; }
      if ((char === "\n" || char === "\r") && !inQuotes) {
        if (char === "\r" && next === "\n") i++;
        row.push(current);
        if (row.some((c) => c.trim().length > 0)) rows.push(row);
        row = []; current = "";
        continue;
      }
      current += char;
    }
    if (current.length > 0 || row.length > 0) {
      row.push(current);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
    }
    return rows;
  };

  const handleImportFile = async (file: File | null) => {
    if (!file || !currentUser) return;
    setImportError(null);
    setImportResult(null);
    setImporting(true);
    try {
      const text = await file.text();
      const rows = parseCsv(text);
      if (rows.length < 2) throw new Error("CSV needs a header row and at least one data row.");

      const headers = rows[0].map((h) => h.trim().toLowerCase());
      const records = rows.slice(1).map((values) => {
        const record: Record<string, string> = {};
        headers.forEach((h, i) => { record[h] = (values[i] ?? "").trim(); });
        return record;
      });

      const mapped = records.map((record) => ({
        schoolName: record.school || record.schoolname || undefined,
        name: record.name ?? "",
        gender: record.gender ? record.gender.toLowerCase() : undefined,
        phone: record.phonenumber || record.phone || undefined,
        parentName: record.fathername || record.parentname || undefined,
        assignedUserId: importAssignUserId ?? null
      }));

      const response = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: mapped })
      });
      const payload = await readJson<{ created?: number; errors?: { index: number; error: string }[]; error?: string }>(response);
      if (!response.ok) throw new Error(payload?.error ?? "Import failed");

      const errorCount = payload?.errors?.length ?? 0;
      setImportResult(`Imported ${payload?.created ?? 0} leads.${errorCount ? ` ${errorCount} rows had errors.` : " All rows imported successfully."}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="actions spread">
        <div>
          <h1 className="page-title">Import Leads</h1>
          <p className="page-subtitle">Bulk upload leads from a CSV file</p>
        </div>
        <div className="actions">
          <Link className="chip light" href="/leads">← Back to Leads</Link>
        </div>
      </div>

      {!currentUser && <AuthCard auth={auth} />}

      {currentUser && !isAdmin && (
        <div className="card muted">Admins only.</div>
      )}

      {currentUser && isAdmin && (
        <>
          <div className="card">
            <h2 style={{ marginTop: 0 }}>CSV Format</h2>
            <p className="muted">Upload a CSV exported from Excel or Google Sheets. Supported column names:</p>
            <div className="grid grid-2" style={{ gap: 8, marginTop: 12 }}>
              {[
                ["name", "Student name (required)"],
                ["school / schoolName", "School name"],
                ["fatherName / parentName", "Parent name"],
                ["phoneNumber / phone", "Phone number"],
                ["gender", "male or female"]
              ].map(([col, desc]) => (
                <div key={col} style={{ background: "#f8fafc", borderRadius: 10, padding: "10px 14px" }}>
                  <code style={{ fontSize: 13, fontWeight: 600 }}>{col}</code>
                  <div className="muted" style={{ marginTop: 2 }}>{desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Upload File</h2>
            {isAdmin && (
              <div style={{ marginBottom: 16 }}>
                <label>Assign all imported leads to</label>
                <select
                  value={importAssignUserId ?? ""}
                  onChange={(e) => setImportAssignUserId(e.target.value ? Number(e.target.value) : null)}
                  style={{ maxWidth: 320 }}
                >
                  <option value="">Leave unassigned (use CSV value if present)</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name} ({user.role === "staff" ? "counselor" : user.role})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={importing}
              onChange={(e) => handleImportFile(e.target.files?.[0] ?? null)}
            />
            {importing && <p className="muted" style={{ marginTop: 8 }}>Importing...</p>}
            {importResult && (
              <div style={{ marginTop: 12, padding: "12px 16px", background: "#dcfce7", borderRadius: 10, color: "#15803d", fontSize: 14 }}>
                {importResult}
              </div>
            )}
            {importError && (
              <div style={{ marginTop: 12, padding: "12px 16px", background: "#fee2e2", borderRadius: 10, color: "#dc2626", fontSize: 14 }}>
                {importError}
              </div>
            )}
            {importResult && (
              <div className="actions" style={{ marginTop: 16 }}>
                <Link className="chip" href="/leads">View Leads</Link>
                <button className="secondary" type="button" onClick={() => { setImportResult(null); setImportError(null); }}>
                  Import More
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
