"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/use-auth";
import type { User, UserRole } from "@/lib/types";

type UserForm = {
  name: string;
  email: string;
  role: UserRole;
  password?: string;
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
    password: ""
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
      password: ""
    });
  };

  useEffect(() => {
    if (!currentUser) {
      return;
    }
    loadUser();
  }, [currentUser, userId]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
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
      const responsePayload = await readJson<{ error?: string }>(response);
      if (!response.ok) {
        throw new Error(responsePayload?.error ?? "Failed to save user");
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
                  <option value="staff">Counselor</option>
                  <option value="admin">Admin</option>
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
