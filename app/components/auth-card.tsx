"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";
import type { AuthState } from "./use-auth";

type AuthCardProps = {
  auth: AuthState;
  title?: string;
};

export const AuthCard = ({ auth, title = "Sign in" }: AuthCardProps) => {
  const { authLoading, currentUser, loginForm, loginError, setLoginForm } =
    auth;

  if (authLoading) {
    return <div className="card">Loading session...</div>;
  }

  if (currentUser) {
    return null;
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      <form className="grid" onSubmit={auth.handleLogin}>
        <div className="grid grid-2">
          <div>
            <label>Email</label>
            <input
              type="email"
              value={loginForm.email}
              autoComplete="email"
              onChange={(event) =>
                setLoginForm((prev) => ({
                  ...prev,
                  email: event.target.value
                }))
              }
              required
            />
          </div>
          <div>
            <label>Password</label>
            <input
              type="password"
              value={loginForm.password}
              autoComplete="current-password"
              onChange={(event) =>
                setLoginForm((prev) => ({
                  ...prev,
                  password: event.target.value
                }))
              }
              required
            />
          </div>
        </div>
        <div className="actions">
          <button className="primary" type="submit">
            Sign in
          </button>
          <Link 
            href="/guide" 
            className="chip"
            style={{ marginLeft: '1rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
          >
            <BookOpen size={14} />
            User Guide
          </Link>
          <a href="/help" className="help-link" style={{ marginLeft: '0.5rem', fontSize: '0.9rem' }}>Help</a>
        </div>
        {loginError && <p className="muted">{loginError}</p>}
      </form>
    </div>
  );
};
