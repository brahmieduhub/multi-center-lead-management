"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";
import type { Branch } from "@/lib/types";

export default function BranchesPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [branches, setBranches] = useState<Branch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [newBranchCode, setNewBranchCode] = useState("");

  const loadBranches = async () => {
    try {
      const response = await fetch('/api/branches');
      if (response.ok) {
        const payload = await readJson<{ branches?: Branch[] }>(response);
        setBranches(payload?.branches ?? []);
      }
    } catch (err) {
      console.error('Failed to load branches:', err);
    }
  };

  useEffect(() => {
    if (currentUser?.role === "super_admin") {
      loadBranches();
    }
  }, [currentUser]);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchName.trim()) return;

    setCreating(true);
    setError(null);
    try {
      const response = await fetch('/api/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newBranchName.trim(),
          code: newBranchCode.trim() || undefined
        })
      });

      if (response.ok) {
        const payload = await readJson<{ branch?: Branch }>(response);
        if (payload?.branch) {
          setBranches(prev => [...prev, payload.branch!]);
          setNewBranchName("");
          setNewBranchCode("");
        }
      } else {
        const payload = await readJson<{ error?: string }>(response);
        setError(payload?.error ?? "Failed to create branch");
      }
    } catch (err) {
      setError("Failed to create branch");
    } finally {
      setCreating(false);
    }
  };

  if (!currentUser) {
    return <AuthCard auth={auth} />;
  }

  if (currentUser.role !== "super_admin") {
    return (
      <div className="grid" style={{ gap: 24 }}>
        <div className="card muted">Only super admins can manage branches.</div>
      </div>
    );
  }

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="actions" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>Branches</h1>
          <p className="muted">Manage branches and locations</p>
        </div>
        <div className="actions">
          <Link className="chip" href="/leads">
            Dashboard
          </Link>
          <Link className="chip" href="/users">
            Users
          </Link>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Create New Branch</h2>
        <form onSubmit={handleCreateBranch} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="grid grid-2">
            <div>
              <label>Branch Name *</label>
              <input
                type="text"
                placeholder="e.g., Suncity Branch"
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                disabled={creating}
              />
            </div>
            <div>
              <label>Branch Code (optional)</label>
              <input
                type="text"
                placeholder="e.g., suncity (auto-generated if empty)"
                value={newBranchCode}
                onChange={(e) => setNewBranchCode(e.target.value)}
                disabled={creating}
              />
            </div>
          </div>
          <div className="actions">
            <button
              type="submit"
              className="primary"
              disabled={creating || !newBranchName.trim()}
            >
              {creating ? "Creating..." : "Create Branch"}
            </button>
          </div>
          {error && <p className="muted" style={{ color: '#dc2626' }}>{error}</p>}
        </form>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>All Branches</h2>
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {branches.length === 0 && (
              <tr>
                <td colSpan={3} className="muted">
                  No branches created yet. Create your first branch above.
                </td>
              </tr>
            )}
            {branches.map((branch) => (
              <tr key={branch.id}>
                <td><code>{branch.code}</code></td>
                <td>{branch.name}</td>
                <td>{new Date(branch.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
