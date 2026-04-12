"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";
import type { User } from "@/lib/types";

export default function UsersPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    name: "",
    role: "",
    createdFrom: "",
    createdTo: ""
  });

  const loadUsers = async () => {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filters.name) params.set("name", filters.name);
      if (filters.role) params.set("role", filters.role);
      if (filters.createdFrom) {
        params.set("createdFrom", `${filters.createdFrom}T00:00:00`);
      }
      if (filters.createdTo) {
        params.set("createdTo", `${filters.createdTo}T23:59:59`);
      }

      const response = await fetch(`/api/users?${params.toString()}`);
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to load users");
      }
      const payload = await readJson<{ data?: User[] }>(response);
      setUsers(payload?.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  useEffect(() => {
    const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
    if (!currentUser || !isAdmin) {
      return;
    }
    loadUsers();
  }, [currentUser]);

  const handleFilterApply = () => {
    loadUsers();
  };

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="actions" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>Users</h1>
          <p className="muted">Admin-only management</p>
        </div>
        <div className="actions">
          <Link className="chip" href="/leads">
            Dashboard
          </Link>
          <Link className="chip" href="/leads">
            Leads
          </Link>
          <Link className="chip" href="/branches">
            Branches
          </Link>
          <Link className="chip" href="/users/new">
            Create user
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
            <h2 style={{ marginTop: 0 }}>Filters</h2>
            <div className="grid grid-2">
              <div>
                <label>Name contains</label>
                <input
                  value={filters.name}
                  onChange={(event) =>
                    setFilters((prev) => ({
                      ...prev,
                      name: event.target.value
                    }))
                  }
                />
              </div>
              <div>
                <label>Role</label>
                <select
                  value={filters.role}
                  onChange={(event) =>
                    setFilters((prev) => ({
                      ...prev,
                      role: event.target.value
                    }))
                  }
                >
                  <option value="">All</option>
                  <option value="admin">Admin</option>
                  <option value="staff">Counselor</option>
                </select>
              </div>
              <div>
                <label>Created from</label>
                <input
                  type="date"
                  value={filters.createdFrom}
                  onChange={(event) =>
                    setFilters((prev) => ({
                      ...prev,
                      createdFrom: event.target.value
                    }))
                  }
                />
              </div>
              <div>
                <label>Created to</label>
                <input
                  type="date"
                  value={filters.createdTo}
                  onChange={(event) =>
                    setFilters((prev) => ({
                      ...prev,
                      createdTo: event.target.value
                    }))
                  }
                />
              </div>
            </div>
            <div className="actions">
              <button className="primary" type="button" onClick={handleFilterApply}>
                Apply filters
              </button>
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  setFilters({ name: "", role: "", createdFrom: "", createdTo: "" });
                }}
              >
                Clear
              </button>
              <button className="secondary" type="button" onClick={auth.handleLogout}>
                Logout
              </button>
            </div>
            {error && <p className="muted">{error}</p>}
          </div>

          <div className="card">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      No users found.
                    </td>
                  </tr>
                )}
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>{user.role === "staff" ? "counselor" : user.role}</td>
                    <td>{new Date(user.createdAt).toLocaleDateString()}</td>
                    <td>
                      <Link className="ghost" href={`/users/${user.id}`}>
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
