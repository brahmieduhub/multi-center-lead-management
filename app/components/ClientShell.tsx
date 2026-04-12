"use client";

import { usePathname } from "next/navigation";
import AppHeader from "./AppHeader";
import { useAuth } from "./auth-context";
import type { ReactNode } from "react";

export default function ClientShell({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const pathname = usePathname();
  const isPortal = pathname === "/";

  if (isPortal) {
    return <div id="app-root">{children}</div>;
  }

  return (
    <div id="app-root">
      <AppHeader currentUser={auth.currentUser} onLogout={auth.handleLogout} />
      <div className="page-content">{children}</div>
    </div>
  );
}
