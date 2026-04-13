"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus, Pencil, Users, GitMerge, Building2 } from "lucide-react";
import { useAuth } from "@/app/components/auth-context";
import { AuthCard } from "@/app/components/auth-card";
import type { Branch } from "@/lib/types";

type BranchRow = Branch & { userCount?: number; leadCount?: number };

export default function BranchesPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/branches");
      if (!res.ok) throw new Error("Failed to load branches");
      const payload = await res.json();
      // Fetch per-branch stats in parallel
      const list: Branch[] = payload.branches ?? [];
      const withStats = await Promise.all(
        list.map(async (b) => {
          try {
            const r = await fetch(`/api/branches/${b.id}`);
            if (!r.ok) return b as BranchRow;
            const d = await r.json();
            return { ...b, userCount: d.data?.userCount ?? 0, leadCount: d.data?.leadCount ?? 0 } as BranchRow;
          } catch {
            return b as BranchRow;
          }
        })
      );
      setBranches(withStats);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) load();
  }, [currentUser]);

  if (!currentUser) return <AuthCard auth={auth} />;

  if (currentUser.role !== "super_admin") {
    return (
      <div className="card muted" style={{ maxWidth: 480 }}>
        Branch management is restricted to Super Admins.
      </div>
    );
  }

  return (
    <div className="grid" style={{ gap: 24 }}>
      {/* Header */}
      <div className="actions spread">
        <div>
          <h1 className="page-title">Branches</h1>
          <p className="page-subtitle">{branches.length} branch{branches.length !== 1 ? "es" : ""} configured</p>
        </div>
        <Link href="/branches/new" className="chip chip-active" style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Plus size={14} /> New Branch
        </Link>
      </div>

      {error && <div className="card" style={{ borderLeft: "4px solid #ef4444", color: "#b91c1c" }}>{error}</div>}

      {/* Cards grid */}
      <div className="grid grid-2" style={{ gap: 16 }}>
        {loading
          ? Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="card" style={{ height: 120, opacity: 0.4 }} />
            ))
          : branches.map((branch) => (
              <div key={branch.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{
                      height: 40, width: 40, borderRadius: 10,
                      background: "#eff6ff", display: "flex", alignItems: "center", justifyContent: "center"
                    }}>
                      <Building2 size={18} color="#2563eb" />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{branch.name}</div>
                      {branch.code && (
                        <div style={{ fontSize: 11, color: "#6b7280", fontFamily: "monospace", marginTop: 2 }}>
                          {branch.code}
                        </div>
                      )}
                    </div>
                  </div>
                  <Link href={`/branches/${branch.id}`} className="chip" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                    <Pencil size={11} /> Edit
                  </Link>
                </div>

                <div style={{ display: "flex", gap: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#374151" }}>
                    <Users size={14} color="#6366f1" />
                    <span><strong>{branch.userCount ?? "—"}</strong> users</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#374151" }}>
                    <GitMerge size={14} color="#10b981" />
                    <span><strong>{branch.leadCount ?? "—"}</strong> leads</span>
                  </div>
                </div>

                <div style={{ fontSize: 12, color: "#9ca3af" }}>
                  Created {new Date(branch.createdAt).toLocaleDateString()}
                </div>
              </div>
            ))}
      </div>
    </div>
  );
}
