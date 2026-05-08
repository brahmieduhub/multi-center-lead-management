"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, Building2, ChevronDown, LayoutDashboard, Users, GitMerge, PhoneCall, BarChart2, Database, Settings, LayoutGrid, LogOut, User as UserIcon, Menu, X } from "lucide-react";
import type { Branch, User } from "@/lib/types";
import { cn } from "@/lib/utils";

type AppTopBarProps = {
  currentUser: User | null;
  onBranchSwitch?: () => Promise<void>;
  onLogout?: () => void;
  isMobile?: boolean;
};

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["super_admin", "branch_admin", "staff"] },
  { href: "/leads", label: "Leads", icon: GitMerge, roles: ["super_admin", "branch_admin", "staff"] },
  { href: "/users", label: "Users", icon: Users, roles: ["super_admin", "branch_admin"] },
  { href: "/assignments", label: "Assignments", icon: GitMerge, roles: ["super_admin", "branch_admin"] },
  { href: "/call-lists", label: "Calls", icon: PhoneCall, roles: ["super_admin", "branch_admin", "staff"] },
  { href: "/reports", label: "Reports", icon: BarChart2, roles: ["super_admin", "branch_admin"] },
  { href: "/reports/framework", label: "Pivot", icon: LayoutGrid, roles: ["super_admin", "branch_admin"] },
  { href: "/branches", label: "Branches", icon: Building2, roles: ["super_admin"] },
  { href: "/admin/sql", label: "SQL", icon: Database, roles: ["super_admin", "branch_admin"] },
  { href: "/profile", label: "Settings", icon: Settings, roles: ["super_admin", "branch_admin", "staff"] },
];

export default function AppTopBar({ currentUser, onBranchSwitch, onLogout, isMobile }: AppTopBarProps) {
  const pathname = usePathname();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [switching, setSwitching] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Define handleBranchSwitch early so useEffect can reference it
  const handleBranchSwitch = async (branchId: string) => {
    setSwitching(true);
    try {
      await fetch("/api/branches/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId: branchId === "all" ? null : Number(branchId) }),
      });
      // Refresh auth context so currentUser.currentBranch updates everywhere
      await onBranchSwitch?.();
    } finally {
      setSwitching(false);
    }
  };

  // Fetch branches for all users - needed for staff to auto-select branch
  useEffect(() => {
    if (!currentUser) return;
    fetch("/api/branches")
      .then((r) => r.json())
      .then((d) => {
        setBranches(d.branches ?? []);
        // Auto-select first branch for non-super-admin users without currentBranch
        if (currentUser.role !== "super_admin" && !currentUser.currentBranch && d.branches?.length > 0) {
          handleBranchSwitch(d.branches[0].id.toString());
        }
      })
      .catch(() => {});
  }, [currentUser]);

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

  const canSwitchBranch = currentUser.role === "super_admin" || currentUser.role === "branch_admin";
  const currentBranchId = currentUser.currentBranch?.id ?? "";
  const currentBranchName = currentUser.currentBranch?.name ?? (currentUser.role === "super_admin" ? "All Branches" : "Select branch...");

  const isStaff = currentUser?.role === "staff";

  if (isMobile) {
    // Staff gets dark theme on mobile, admins get light theme
    const headerBg = isStaff ? "bg-slate-800 border-slate-700" : "bg-white border-gray-100";
    const logoText = isStaff ? "text-slate-200" : "text-gray-800";
    const navText = isStaff ? "text-slate-300 hover:bg-slate-700" : "text-gray-600 hover:bg-gray-100";
    const menuBtnBg = isStaff ? "bg-slate-700 hover:bg-slate-600" : "bg-gray-100 hover:bg-gray-200";
    const menuBtnText = isStaff ? "text-slate-300" : "text-gray-600";
    const dropdownBg = isStaff ? "bg-slate-800 border-slate-700" : "bg-white border-gray-200";

    return (
      <>
        <header className={`h-14 border-b flex items-center px-3 gap-2 shrink-0 ${headerBg}`}>
          {/* Logo */}
          <Link href="/dashboard" className="flex items-center gap-2 shrink-0">
            <img src="/images/logo.png" alt="Logo" className="h-7 w-7 rounded" />
            <span className={`font-bold text-sm hidden sm:inline ${logoText}`}>BRAHMI</span>
          </Link>

          {/* Simplified nav for mobile - scrollable */}
          <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 mx-2">
            {accessibleItems.slice(0, 5).map((item) => {
              const Icon = item.icon;
              const isActive = pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors",
                    isActive
                      ? "bg-blue-600 text-white"
                      : navText
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden xs:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Mobile menu button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors shrink-0 ${menuBtnBg}`}
          >
            {mobileMenuOpen ? <X className={`h-4 w-4 ${menuBtnText}`} /> : <Menu className={`h-4 w-4 ${menuBtnText}`} />}
          </button>
        </header>

        {/* Mobile menu dropdown */}
        {mobileMenuOpen && (
          <div className={`fixed top-14 left-0 right-0 border-b shadow-lg z-50 max-h-[calc(100vh-3.5rem)] overflow-y-auto ${dropdownBg}`}>
            <div className="p-3">
              {/* More nav items */}
              {accessibleItems.length > 5 && (
                <div className="mb-3">
                  <p className={`text-xs font-semibold uppercase tracking-wider mb-2 px-2 ${isStaff ? "text-slate-400" : "text-gray-400"}`}>More</p>
                  <div className="grid grid-cols-2 gap-1">
                    {accessibleItems.slice(5).map((item) => {
                      const Icon = item.icon;
                      const isActive = pathname?.startsWith(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            "flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                            isActive
                              ? "bg-blue-600 text-white"
                              : isStaff ? "text-slate-300 hover:bg-slate-700" : "text-gray-600 hover:bg-gray-100"
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* User section */}
              <div className={`border-t pt-3 ${isStaff ? "border-slate-700" : "border-gray-100"}`}>
                <div className="flex items-center gap-3 px-2 mb-3">
                  <div className="h-8 w-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
                    {currentUser.name?.[0]?.toUpperCase() ?? "U"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-semibold truncate ${isStaff ? "text-slate-200" : "text-gray-800"}`}>{currentUser.name}</div>
                    <div className={`text-xs ${isStaff ? "text-slate-400" : "text-gray-500"}`}>{roleLabel}</div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link
                    href="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-center gap-1.5 flex-1 px-3 py-2 text-sm rounded-lg transition-colors ${isStaff ? "text-slate-300 bg-slate-700 hover:bg-slate-600" : "text-gray-600 bg-gray-100 hover:bg-gray-200"}`}
                  >
                    <UserIcon className="h-4 w-4" />
                    Profile
                  </Link>
                  {onLogout && (
                    <button
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onLogout();
                      }}
                      className={`flex items-center justify-center gap-1.5 flex-1 px-3 py-2 text-sm rounded-lg transition-colors ${isStaff ? "text-red-400 bg-slate-800 border border-slate-700 hover:bg-slate-700" : "text-red-600 bg-red-50 hover:bg-red-100"}`}
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <header className="h-14 bg-white border-b border-gray-100 flex items-center px-6 gap-4 shrink-0">
      {/* Branch pill */}
      <div className="flex items-center gap-2">
        <Building2 className="h-4 w-4 text-gray-400 shrink-0" />
        {canSwitchBranch ? (
          /* super_admin / branch_admin: interactive dropdown */
          <div className="relative">
            <select
              value={currentBranchId}
              onChange={(e) => handleBranchSwitch(e.target.value)}
              disabled={switching}
              className="appearance-none pl-2 pr-7 py-1 text-sm font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
              style={{ minWidth: 140 }}
            >
              {currentUser.role === "super_admin" && <option value="all">All Branches</option>}
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
          </div>
        ) : (
          /* staff: show assigned branch name */
          <span className="px-2.5 py-1 text-sm font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-lg select-none">
            {currentUser.currentBranch?.name ?? branches[0]?.name ?? "No branch assigned"}
          </span>
        )}
      </div>

      <div className="flex items-center gap-3 ml-auto">
        {/* Notification bell */}
        <button className="h-8 w-8 rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center hover:bg-gray-100 transition-colors">
          <Bell className="h-4 w-4 text-gray-500" />
        </button>

        {/* User badge */}
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
            {currentUser.name?.[0]?.toUpperCase() ?? "U"}
          </div>
          <div>
            <div className="text-sm font-semibold text-gray-800 leading-tight">{currentUser.name}</div>
            <div className="text-xs text-gray-500 leading-tight">{roleLabel}</div>
          </div>
        </div>
      </div>
    </header>
  );
}
