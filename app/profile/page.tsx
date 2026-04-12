"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";
import type { User } from "@/lib/types";

export default function ProfilePage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: ""
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = async () => {
    setError(null);
    try {
      const response = await fetch("/api/profile");
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to load profile");
      }
      const payload = await readJson<{ data?: User }>(response);
      if (payload?.data) {
        setForm({
          name: payload.data.name ?? "",
          email: payload.data.email ?? "",
          password: ""
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  useEffect(() => {
    if (!currentUser) {
      return;
    }
    loadProfile();
  }, [currentUser]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to update profile");
      }
      const payload = await readJson<{ data?: User }>(response);
      if (payload?.data) {
        setForm((prev) => ({ ...prev, password: "" }));
      }
      setMessage("Profile updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="actions" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>Profile</h1>
          <p className="muted">Update your account details</p>
        </div>
        <div className="actions">
          <Link className="chip" href="/leads">
            Leads
          </Link>
        </div>
      </div>

      {!currentUser ? (
        <AuthCard auth={auth} />
      ) : (
        <div className="card">
          <form className="grid" onSubmit={handleSave}>
            <div className="grid grid-2">
              <div>
                <label>Name</label>
                <input
                  value={form.name}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, name: event.target.value }))
                  }
                />
              </div>
              <div>
                <label>Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, email: event.target.value }))
                  }
                />
              </div>
            </div>
            <div>
              <label>New password</label>
              <input
                type="password"
                value={form.password}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, password: event.target.value }))
                }
                placeholder="Leave blank to keep the current password"
              />
            </div>
            <div className="actions">
              <button className="primary" type="submit" disabled={loading}>
                {loading ? "Saving..." : "Save changes"}
              </button>
              <button
                className="secondary"
                type="button"
                onClick={auth.handleLogout}
              >
                Logout
              </button>
            </div>
            {message && <p className="muted">{message}</p>}
            {error && <p className="muted">{error}</p>}
          </form>
        </div>
      )}
    </div>
  );
}
