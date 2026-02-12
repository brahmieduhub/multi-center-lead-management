"use client";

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

  if (!currentUser) {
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
          </div>
          {loginError && <p className="muted">{loginError}</p>}
        </form>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="actions" style={{ justifyContent: "space-between" }}>
        <div>
          <strong>{currentUser.name}</strong>
          <div className="muted">
            {currentUser.email} •{" "}
            {(currentUser.role === "staff" ? "COUNSELOR" : currentUser.role.toUpperCase())}
          </div>
        </div>
        <button className="secondary" type="button" onClick={auth.handleLogout}>
          Logout
        </button>
      </div>
    </div>
  );
};
