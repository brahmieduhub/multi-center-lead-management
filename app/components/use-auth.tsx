"use client";

import { useEffect, useState } from "react";
import type { User } from "@/lib/types";
import { readJson } from "@/app/components/http";

export type AuthState = {
  currentUser: User | null;
  authLoading: boolean;
  loginForm: { email: string; password: string };
  loginError: string | null;
  handleLogin: (event: React.FormEvent) => Promise<void>;
  handleLogout: () => Promise<void>;
  refresh: () => Promise<void>;
  setLoginForm: React.Dispatch<
    React.SetStateAction<{ email: string; password: string }>
  >;
};

export const useAuth = (): AuthState => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [loginError, setLoginError] = useState<string | null>(null);

  const refresh = async () => {
    setAuthLoading(true);
    try {
      const response = await fetch("/api/auth/me");
      if (!response.ok) {
        setCurrentUser(null);
        return;
      }
      const payload = await readJson<{ data?: User }>(response);
      setCurrentUser(payload?.data ?? null);
    } finally {
      setAuthLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm)
      });
      const payload = await readJson<{ data?: User; error?: string }>(response);
      if (!response.ok) {
        throw new Error(payload?.error ?? "Login failed");
      }
      setCurrentUser(payload?.data ?? null);
      setLoginForm({ email: "", password: "" });
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
  };

  return {
    currentUser,
    authLoading,
    loginForm,
    loginError,
    handleLogin,
    handleLogout,
    refresh,
    setLoginForm
  };
};
