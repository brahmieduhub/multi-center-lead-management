"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/app/components/auth-context";
import { AuthCard } from "@/app/components/auth-card";

type BranchForm = { name: string; code: string };

export default function BranchEditPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const isNew = id === "new";

  const auth = useAuth();
  const { currentUser } = auth;

  const [form, setForm] = useState<BranchForm>({ name: "", code: "" });
  const [stats, setStats] = useState<{ userCount: number; leadCount: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!currentUser || isNew) return;
    fetch(`/api/branches/${id}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.data) {
          setForm({ name: d.data.name ?? "", code: d.data.code ?? "" });
          setStats({ userCount: d.data.userCount ?? 0, leadCount: d.data.leadCount ?? 0 });
        }
      })
      .catch(() => setError("Failed to load branch"));
  }, [currentUser, id, isNew]);

  // Auto-generate code from name when creating
  const handleNameChange = (name: string) => {
    setForm((prev) => ({
      name,
      code: isNew
        ? name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10)
        : prev.code,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(isNew ? "/api/branches" : `/api/branches/${id}`, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name, code: form.code }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Failed to save");
      router.push("/branches");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Delete branch "${form.name}"? This cannot be undone.`)) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/branches/${id}`, { method: "DELETE" });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Failed to delete");
      router.push("/branches");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  if (!currentUser) return <AuthCard auth={auth} />;

  if (currentUser.role !== "super_admin") {
    return <div className="card muted">Super Admins only.</div>;
  }

  return (
    <div className="grid" style={{ gap: 24 }}>
      {/* Header */}
      <div className="actions spread">
        <div>
          <h1 className="page-title">{isNew ? "New Branch" : "Edit Branch"}</h1>
          <p className="page-subtitle">Super Admin only</p>
        </div>
        <Link href="/branches" className="chip">← Back to Branches</Link>
      </div>

      {/* Stats (edit mode only) */}
      {!isNew && stats && (
        <div className="grid grid-2" style={{ gap: 12 }}>
          <div className="card soft" style={{ textAlign: "center" }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: "#6366f1" }}>{stats.userCount}</div>
            <div className="muted">Users in branch</div>
          </div>
          <div className="card soft" style={{ textAlign: "center" }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: "#10b981" }}>{stats.leadCount}</div>
            <div className="muted">Leads in branch</div>
          </div>
        </div>
      )}

      {/* Form */}
      <div className="card">
        <form className="grid" onSubmit={handleSubmit} style={{ gap: 16 }}>
          <div className="grid grid-2" style={{ gap: 12 }}>
            <div>
              <label>Branch Name *</label>
              <input
                value={form.name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Chennai Main"
                required
              />
            </div>
            <div>
              <label>Branch Code</label>
              <input
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) }))}
                placeholder="Auto-generated from name"
                style={{ fontFamily: "monospace" }}
              />
              <p className="muted" style={{ marginTop: 4, marginBottom: 0 }}>
                Short identifier, uppercase letters/numbers only (max 10 chars)
              </p>
            </div>
          </div>

          <div className="actions">
            <button className="primary" type="submit" disabled={loading}>
              {loading ? "Saving…" : isNew ? "Create Branch" : "Save Changes"}
            </button>
            {!isNew && (
              <button
                type="button"
                className="secondary"
                onClick={handleDelete}
                disabled={loading || (stats !== null && (stats.userCount > 0 || stats.leadCount > 0))}
                title={
                  stats && (stats.userCount > 0 || stats.leadCount > 0)
                    ? "Cannot delete: branch has users or leads"
                    : "Delete this branch"
                }
              >
                Delete
              </button>
            )}
          </div>

          {error && (
            <p className="muted" style={{ color: "#ef4444" }}>{error}</p>
          )}

          {!isNew && stats && (stats.userCount > 0 || stats.leadCount > 0) && (
            <p className="muted" style={{ fontSize: 12 }}>
              This branch has active users or leads and cannot be deleted.
              Reassign them first.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
