"use client";

import { ReactNode } from "react";
import { AuthCard } from "./auth-card";
import { useAuth } from "./use-auth";

type PageLayoutProps = {
  children: ReactNode;
  title?: string;
  description?: string;
  requireAuth?: boolean;
  requireAdmin?: boolean;
};

export default function PageLayout({
  children,
  title,
  description,
  requireAuth = true,
  requireAdmin = false
}: PageLayoutProps) {
  const auth = useAuth();
  const { currentUser } = auth;

  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";

  return (
    <div className="grid" style={{ gap: 24 }}>
      {requireAuth && !currentUser ? (
        <div className="grid" style={{ gap: 24, maxWidth: "600px", margin: "0 auto" }}>
          <AuthCard auth={auth} />
        </div>
      ) : requireAdmin && !isAdmin ? (
        <div className="card muted" style={{ maxWidth: "600px", margin: "0 auto" }}>
          Access denied. Admin privileges required.
        </div>
      ) : (
        <>
          {(title || description) && (
            <div style={{ marginBottom: "1rem" }}>
              {title && <h1 className="page-title">{title}</h1>}
              {description && <p className="page-subtitle">{description}</p>}
            </div>
          )}
          {children}
        </>
      )}
    </div>
  );
}
