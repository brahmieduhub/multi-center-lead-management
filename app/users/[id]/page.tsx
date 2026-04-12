"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";
import type { User, UserRole, Branch } from "@/lib/types";

type UserForm = {
  name: string;
  email: string;
  role: UserRole;
  password?: string;
  branchIds?: number[];
};

export default function UserEditPage() {
  const params = useParams();
  const router = useRouter();
  const userId = params.id as string;
  const isNew = userId === "new";

  const auth = useAuth();
  const { currentUser } = auth;
  const [form, setForm] = useState<UserForm>({
    name: "",
    email: "",
    role: "staff",
    password: "",
    branchIds: []
  });
  const [branches, setBranches] = useState<Branch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [creatingBranch, setCreatingBranch] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [newBranchCode, setNewBranchCode] = useState("");

  const loadBranches = async () => {
    try {
      const response = await fetch('/api/branches');
      if (response.ok) {
        const payload = await readJson<{ data?: Branch[] }>(response);
        setBranches(payload?.data ?? []);
      }
    } catch (err) {
      console.error('Failed to load branches:', err);
    }
  };

  const loadUserBranches = async () => {
    if (isNew) return;
    try {
      const response = await fetch(`/api/users/${userId}/branches`);
      if (response.ok) {
        const payload = await readJson<{ data?: Branch[] }>(response);
        const branchIds = (payload?.data ?? []).map(b => b.id);
        setForm(prev => ({ ...prev, branchIds }));
      }
    } catch (err) {
      console.error('Failed to load user branches:', err);
    }
  };

  const loadUser = async () => {
    const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
    if (!currentUser || !isAdmin || isNew) {
      return;
    }
    const response = await fetch(`/api/users/${userId}`);
    if (!response.ok) {
      const payload = await readJson<{ error?: string }>(response);
      setError(payload?.error ?? "Failed to load user");
      return;
    }
    const payload = await readJson<{ data?: User }>(response);
    setForm({
      name: payload?.data?.name ?? "",
      email: payload?.data?.email ?? "",
      role: payload?.data?.role ?? "staff",
      password: "",
      branchIds: []
    });
    await loadUserBranches();
  };

  useEffect(() => {
    if (!currentUser) {
      return;
    }
    loadBranches();
    loadUser();
  }, [currentUser, userId]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      // 1. Create/update the user
      const endpoint = isNew ? "/api/users" : `/api/users/${userId}`;
      const method = isNew ? "POST" : "PUT";
      const payload = {
        name: form.name,
        email: form.email,
        role: form.role,
        password: form.password || undefined
      };
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const responsePayload = await readJson<{ error?: string; data?: User }>(response);
      if (!response.ok) {
        throw new Error(responsePayload?.error ?? "Failed to save user");
      }
      
      // 2. Update branch assignments
      const targetUserId = isNew ? responsePayload?.data?.id : userId;
      if (targetUserId && form.branchIds && form.branchIds.length > 0) {
        const branchResponse = await fetch(`/api/users/${targetUserId}/branches`, {
          method: 'POST',
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ branchIds: form.branchIds })
        });
        if (!branchResponse.ok) {
          console.error('Failed to update branch assignments');
        }
      }
      
      router.push("/users");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (isNew || !confirm("Delete this user?")) {
      return;
    }
    const response = await fetch(`/api/users/${userId}`, { method: "DELETE" });
    if (!response.ok) {
      const payload = await readJson<{ error?: string }>(response);
      setError(payload?.error ?? "Failed to delete user");
      return;
    }
    router.push("/users");
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchName.trim()) return;

    setCreatingBranch(true);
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
          setBranches([payload.branch]);
          setForm(prev => ({ ...prev, branchIds: [payload.branch!.id] }));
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
      setCreatingBranch(false);
    }
  };

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="actions" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>{isNew ? "Create user" : "Edit user"}</h1>
          <p className="muted">Admins only</p>
        </div>
        <div className="actions">
          <Link className="chip" href="/users">
            Back to Users
          </Link>
          <Link className="chip" href="/leads">
            Dashboard
          </Link>
        </div>
      </div>

      {!currentUser ? (
        <AuthCard auth={auth} />
      ) : currentUser.role !== "super_admin" && currentUser.role !== "branch_admin" ? (
        <div className="card muted">Admins only.</div>
      ) : (
        <div className="card">
          <form className="grid" onSubmit={handleSubmit}>
            <div className="grid grid-2">
              <div>
                <label>Name</label>
                <input
                  value={form.name}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      name: event.target.value
                    }))
                  }
                  required
                />
              </div>
              <div>
                <label>Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      email: event.target.value
                    }))
                  }
                  required
                />
              </div>
              <div>
                <label>Role</label>
                <select
                  value={form.role}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      role: event.target.value as UserRole
                    }))
                  }
                >
                  <option value="staff">Staff / Counselor</option>
                  <option value="branch_admin">Branch Admin</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <div>
                <label>Password</label>
                <input
                  type="password"
                  value={form.password ?? ""}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      password: event.target.value
                    }))
                  }
                  placeholder={isNew ? "Set a password" : "Leave blank to keep"}
                />
              </div>
            </div>
            
            <div>
              <label>Branch Access</label>
              <div style={{ 
                border: '1px solid #ddd', 
                borderRadius: '4px', 
                padding: '12px',
                background: '#f9f9f9'
              }}>
                {branches.length === 0 ? (
                  currentUser?.role === "super_admin" ? (
                    <div style={{ padding: '12px 0' }}>
                      <p style={{ margin: '0 0 12px 0', color: '#856404' }}>
                        <strong>No branches yet.</strong> Create your first branch to continue:
                      </p>
                      <form onSubmit={handleCreateBranch} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <input
                          type="text"
                          placeholder="Branch name (e.g., Main Branch)"
                          value={newBranchName}
                          onChange={(e) => setNewBranchName(e.target.value)}
                          disabled={creatingBranch}
                          style={{ padding: '8px', borderRadius: '4px', border: '1px solid #ddd' }}
                        />
                        <input
                          type="text"
                          placeholder="Branch code (optional, auto-generated if empty)"
                          value={newBranchCode}
                          onChange={(e) => setNewBranchCode(e.target.value)}
                          disabled={creatingBranch}
                          style={{ padding: '8px', borderRadius: '4px', border: '1px solid #ddd' }}
                        />
                        <button
                          type="submit"
                          disabled={creatingBranch || !newBranchName.trim()}
                          className="primary"
                          style={{ alignSelf: 'flex-start' }}
                        >
                          {creatingBranch ? "Creating..." : "Create First Branch"}
                        </button>
                      </form>
                    </div>
                  ) : (
                    <p className="muted" style={{ margin: 0 }}>
                      No branches available. Please contact a super admin to create a branch.
                    </p>
                  )
                ) : (
                  <div style={{ display: 'grid', gap: '8px' }}>
                    {branches.map(branch => (
                      <label key={branch.id} style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '8px',
                        cursor: 'pointer'
                      }}>
                        <input
                          type="checkbox"
                          checked={(form.branchIds ?? []).includes(branch.id)}
                          onChange={(e) => {
                            const branchIds = form.branchIds ?? [];
                            if (e.target.checked) {
                              setForm(prev => ({ 
                                ...prev, 
                                branchIds: [...branchIds, branch.id] 
                              }));
                            } else {
                              setForm(prev => ({ 
                                ...prev, 
                                branchIds: branchIds.filter(id => id !== branch.id) 
                              }));
                            }
                          }}
                        />
                        <span>{branch.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <p className="muted" style={{ marginTop: '8px', marginBottom: 0 }}>
                Select which branches this user can access. Users must be assigned to at least one branch.
              </p>
            </div>
            <div className="actions">
              <button className="primary" disabled={loading} type="submit">
                {isNew ? "Create user" : "Save changes"}
              </button>
              {!isNew && (
                <button
                  className="secondary"
                  type="button"
                  onClick={handleDelete}
                >
                  Delete
                </button>
              )}
            </div>
            {error && <p className="muted">{error}</p>}
          </form>
        </div>
      )}
    </div>
  );
}
