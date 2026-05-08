"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  PhoneCall,
  BarChart2,
  Database,
  Settings,
  LogOut,
  User,
  GitMerge,
  Building2,
  LayoutGrid,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { User as UserType } from "@/lib/types";

type AppSidebarProps = {
  currentUser: UserType | null;
  onLogout?: () => void;
};

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["super_admin", "branch_admin", "staff"] },
  { href: "/leads", label: "Leads", icon: GitMerge, roles: ["super_admin", "branch_admin", "staff"] },
  { href: "/users", label: "Users", icon: Users, roles: ["super_admin", "branch_admin"] },
  { href: "/assignments", label: "Assignments", icon: GitMerge, roles: ["super_admin", "branch_admin"] },
  { href: "/call-lists", label: "Call Lists", icon: PhoneCall, roles: ["super_admin", "branch_admin", "staff"] },
  { href: "/reports", label: "Reports", icon: BarChart2, roles: ["super_admin", "branch_admin"] },
  { href: "/reports/framework", label: "Pivot dashboards", icon: LayoutGrid, roles: ["super_admin", "branch_admin"] },
  { href: "/branches", label: "Branches", icon: Building2, roles: ["super_admin"] },
  { href: "/admin/sql", label: "SQL Console", icon: Database, roles: ["super_admin", "branch_admin"] },
  { href: "/profile", label: "Settings", icon: Settings, roles: ["super_admin", "branch_admin", "staff"] },
];

export default function AppSidebar({ currentUser, onLogout }: AppSidebarProps) {
  const pathname = usePathname();

  if (!currentUser) return null;

  const accessibleItems = navItems
    .filter((item) => item.roles.includes(currentUser.role))
    .map((item) =>
      currentUser.role === "staff" && item.href === "/call-lists"
        ? { ...item, href: "/call-lists/my" }
        : item
    );

  const roleLabel =
    currentUser.role === "super_admin"
      ? "Super Admin"
      : currentUser.role === "branch_admin"
      ? "Branch Admin"
      : "Staff";

  return (
    <aside className="fixed top-0 left-0 h-screen w-56 flex flex-col z-50 hidden md:flex" style={{ background: "#1a2744" }}>
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
        <img src="/images/logo.png" alt="Logo" className="h-8 w-8 rounded" />
        <div>
          <div className="text-white font-bold text-sm leading-tight">BRAHMI EduHUB</div>
          <div className="text-slate-400 text-xs">Lead Management</div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-4 px-3">
        <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider px-3 mb-2">Menu</p>
        <ul className="space-y-1">
          {accessibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname?.startsWith(item.href);
            return (
              <li key={`${item.href}-${item.label}`}>
                <Link
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                    isActive
                      ? "bg-blue-600 text-white"
                      : "text-slate-400 hover:bg-white/10 hover:text-white"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* User footer */}
      <div className="px-4 py-4 border-t border-white/10">
        <div className="flex items-center gap-3 mb-3">
          <div className="h-8 w-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
            {currentUser.name?.[0]?.toUpperCase() ?? "U"}
          </div>
          <div className="min-w-0">
            <div className="text-white text-xs font-semibold truncate">{currentUser.name}</div>
            <div className="text-slate-400 text-xs">{roleLabel}</div>
          </div>
        </div>
        <div className="flex gap-2">
          <Link
            href="/profile"
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
          >
            <User className="h-3 w-3" />
            Profile
          </Link>
          {onLogout && (
            <button
              onClick={onLogout}
              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors ml-auto"
            >
              <LogOut className="h-3 w-3" />
              Logout
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
