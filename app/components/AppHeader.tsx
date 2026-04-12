"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import BranchSelector from "./BranchSelector";
import type { User } from "@/lib/types";

type AppHeaderProps = {
  currentUser: User | null;
  onLogout?: () => void;
};

export default function AppHeader({ currentUser, onLogout }: AppHeaderProps) {
  const pathname = usePathname();
  
  if (!currentUser) {
    return null;
  }

  const isAdmin = currentUser.role === "super_admin" || currentUser.role === "branch_admin";

  const navLinks = [
    { href: "/leads", label: "Leads", roles: ["super_admin", "branch_admin", "staff"] },
    { href: "/users", label: "Users", roles: ["super_admin", "branch_admin"] },
    { href: "/assignments", label: "Assignments", roles: ["super_admin", "branch_admin"] },
    { href: "/call-lists", label: "Call Lists", roles: ["super_admin", "branch_admin", "staff"] },
    { href: "/reports", label: "Reports", roles: ["super_admin", "branch_admin"] }
  ];

  const accessibleLinks = navLinks.filter(link => 
    link.roles.includes(currentUser.role)
  );

  return (
    <header className="app-header" style={{
      padding: "1rem 2rem",
      backgroundColor: "#fff",
      borderBottom: "1px solid #e5e7eb",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: "2rem",
      flexWrap: "wrap"
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
        <Link href="/leads" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <img
            src="/images/logo.png"
            alt="Brahmi EduHUB"
            style={{ height: "32px", width: "32px" }}
          />
          <div>
            <div style={{ fontWeight: "bold", fontSize: "1.125rem", color: "#1f2937" }}>
              BRAHMI EduHUB
            </div>
            <div style={{ fontSize: "0.75rem", color: "#6b7280" }}>
              Lead Management
            </div>
          </div>
        </Link>
      </div>

      <nav style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", flex: 1 }}>
        {accessibleLinks.map(link => (
          <Link
            key={link.href}
            href={link.href}
            className={pathname?.startsWith(link.href) ? "chip chip-active" : "chip"}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
        <BranchSelector />
        
        <div style={{ 
          display: "flex", 
          alignItems: "center", 
          gap: "0.75rem",
          paddingLeft: "1rem",
          borderLeft: "1px solid #e5e7eb"
        }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "0.875rem", fontWeight: "500", color: "#1f2937" }}>
              {currentUser.name}
            </div>
            <div style={{ fontSize: "0.75rem", color: "#6b7280" }}>
              {currentUser.role === "super_admin" ? "Super Admin" : 
               currentUser.role === "branch_admin" ? "Branch Admin" : "Staff"}
            </div>
          </div>
          
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <Link href="/profile" className="chip">
              Profile
            </Link>
            {onLogout && (
              <button onClick={onLogout} className="chip" style={{ cursor: "pointer" }}>
                Logout
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
