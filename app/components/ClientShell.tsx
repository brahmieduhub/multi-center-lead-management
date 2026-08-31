"use client";

import { usePathname } from "next/navigation";
import AppSidebar from "./AppSidebar";
import AppTopBar from "./AppTopBar";
import { useAuth } from "./auth-context";
import { useIsMobile } from "./use-mobile";
import AiChatWidget from "./AiChatWidget";
import type { ReactNode } from "react";

export default function ClientShell({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const pathname = usePathname();
  const isPortal = pathname === "/";
  const isMobile = useIsMobile(768);

  if (isPortal) {
    return <div id="app-root">{children}</div>;
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      {!isMobile && (
        <AppSidebar currentUser={auth.currentUser} onLogout={auth.handleLogout} />
      )}
      <div
        className="flex flex-col flex-1 min-h-screen"
        style={{ marginLeft: auth.currentUser && !isMobile ? "224px" : "0" }}
      >
        <AppTopBar
          currentUser={auth.currentUser}
          onBranchSwitch={auth.refresh}
          onLogout={auth.handleLogout}
          isMobile={isMobile}
        />
        <main className="flex-1 p-4 md:p-6 overflow-auto">
          {children}
        </main>
      </div>

      {/* Global AI Assistant Floating Chatbox */}
      {auth.currentUser && <AiChatWidget />}
    </div>
  );
}
