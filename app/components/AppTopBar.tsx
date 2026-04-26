"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, Building2, ChevronDown } from "lucide-react";
import type { Branch, User } from "@/lib/types";

type AppTopBarProps = {
  currentUser: User | null;
  onBranchSwitch?: () => Promise<void>;
};

export default function AppTopBar({ currentUser, onBranchSwitch }: AppTopBarProps) {
  const router = useRouter();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [switching, setSwitching] = useState(false);

  // super_admin and branch_admin can switch between all branches
  useEffect(() => {
    if (currentUser?.role !== "super_admin" && currentUser?.role !== "branch_admin") return;
    fetch("/api/branches")
      .then((r) => r.json())
      .then((d) => setBranches(d.branches ?? []))
      .catch(() => {});
  }, [currentUser?.role]);

  if (!currentUser) return null;

  const roleLabel =
    currentUser.role === "super_admin"
      ? "Super Admin"
      : currentUser.role === "branch_admin"
      ? "Branch Admin"
      : "Staff";

  const canSwitchBranch = currentUser.role === "super_admin" || currentUser.role === "branch_admin";
  const currentBranchId = currentUser.currentBranch?.id ?? "";
  const currentBranchName = currentUser.currentBranch?.name ?? (currentUser.role === "super_admin" ? "All Branches" : "Select branch...");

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
          /* staff: hardcoded badge */
          <span className="px-2.5 py-1 text-sm font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-lg select-none">
            {currentUser.currentBranch?.name ?? "No branch assigned"}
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
