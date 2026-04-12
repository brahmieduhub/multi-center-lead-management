"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";
import type { LeadInput, LeadStatus, School, User } from "@/lib/types";

const emptyForm: LeadInput = {
  schoolId: null,
  name: "",
  gender: undefined,
  phone: "",
  parentName: "",
  status: "new",
  followupDate: "",
  sourceOfData: "",
  comments: "",
  assignedUserId: null
};

const statusOptions: LeadStatus[] = ["new", "in progress", "closed", "admitted"];

export default function NewLeadPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const router = useRouter();
  const [form, setForm] = useState<LeadInput>(emptyForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [newSchoolName, setNewSchoolName] = useState("");

  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";

  useEffect(() => {
    if (!currentUser || !isAdmin) return;
    Promise.all([fetch("/api/users"), fetch("/api/schools")]).then(async ([ur, sr]) => {
      if (ur.ok) {
        const p = await readJson<{ data?: User[] }>(ur);
        setUsers(p?.data ?? []);
      }
      if (sr.ok) {
        const p = await readJson<{ data?: School[] }>(sr);
        setSchools(p?.data ?? []);
      }
    });
  }, [currentUser]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to save lead");
      }
      router.push("/leads");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="actions spread">
        <div>
          <h1 className="page-title">Add New Lead</h1>
          <p className="page-subtitle">Create a single lead manually</p>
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
        <div className="card">
          <form className="grid" onSubmit={handleSubmit}>
            <div className="grid grid-2">
              <div>
                <label>School</label>
                <select
                  value={form.schoolId ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, schoolId: e.target.value ? Number(e.target.value) : null }))}
                >
                  <option value="">Select school</option>
                  {schools.map((school) => (
                    <option key={school.id} value={school.id}>{school.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label>Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Student name"
                />
              </div>
              <div>
                <label>Gender</label>
                <select
                  value={form.gender ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value ? (e.target.value as "male" | "female") : undefined }))}
                >
                  <option value="">Select gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
              <div>
                <label>Phone</label>
                <input
                  value={form.phone ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div>
                <label>Parent Name</label>
                <input
                  value={form.parentName ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, parentName: e.target.value }))}
                  placeholder="Parent / father name"
                />
              </div>
              <div>
                <label>Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as LeadStatus }))}
                >
                  {statusOptions.map((s) => (
                    <option key={s} value={s}>{s.toUpperCase()}</option>
                  ))}
                </select>
              </div>
              <div>
                <label>Follow-up Date</label>
                <input
                  type="date"
                  value={form.followupDate ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, followupDate: e.target.value }))}
                />
              </div>
              <div>
                <label>Source of Data</label>
                <input
                  value={form.sourceOfData ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, sourceOfData: e.target.value }))}
                  placeholder="Website, referral, etc."
                />
              </div>
              <div>
                <label>Assigned to</label>
                <select
                  value={form.assignedUserId ?? ""}
                  onChange={(e) => setForm((p) => ({ ...p, assignedUserId: e.target.value ? Number(e.target.value) : null }))}
                >
                  <option value="">Unassigned</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name} ({user.role === "staff" ? "counselor" : user.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label>Add new school (optional)</label>
                <div className="actions">
                  <input
                    value={newSchoolName}
                    onChange={(e) => setNewSchoolName(e.target.value)}
                    placeholder="New school name"
                  />
                  <button
                    className="secondary"
                    type="button"
                    onClick={async () => {
                      if (!newSchoolName.trim()) return;
                      const response = await fetch("/api/schools", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ name: newSchoolName })
                      });
                      if (response.ok) {
                        setNewSchoolName("");
                        const sr = await fetch("/api/schools");
                        if (sr.ok) {
                          const p = await readJson<{ data?: School[] }>(sr);
                          setSchools(p?.data ?? []);
                        }
                      }
                    }}
                  >
                    Add School
                  </button>
                </div>
              </div>
            </div>
            <div>
              <label>Comments</label>
              <textarea
                value={form.comments ?? ""}
                onChange={(e) => setForm((p) => ({ ...p, comments: e.target.value }))}
                placeholder="Add comments..."
              />
            </div>
            {error && <p className="muted">{error}</p>}
            <div className="actions">
              <button className="primary" disabled={loading} type="submit">
                {loading ? "Saving..." : "Create Lead"}
              </button>
              <Link className="chip light" href="/leads">Cancel</Link>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
