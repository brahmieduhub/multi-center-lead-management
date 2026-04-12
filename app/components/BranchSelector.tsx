"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Branch } from "@/lib/types";

type BranchData = {
  branches: Branch[];
  currentBranch: Branch | null;
};

export default function BranchSelector() {
  const router = useRouter();
  const [data, setData] = useState<BranchData | null>(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    fetchBranches();
  }, []);

  const fetchBranches = async () => {
    try {
      const res = await fetch("/api/branches");
      if (res.ok) {
        const data = await res.json();
        setData(data);
      }
    } catch (error) {
      console.error("Failed to fetch branches:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleBranchChange = async (branchId: string) => {
    setSwitching(true);
    try {
      const res = await fetch("/api/branches/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          branchId: branchId === "all" ? null : Number(branchId) 
        })
      });

      if (res.ok) {
        router.refresh();
      } else {
        const error = await res.json();
        alert(error.error || "Failed to switch branch");
      }
    } catch (error) {
      console.error("Failed to switch branch:", error);
      alert("Failed to switch branch");
    } finally {
      setSwitching(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-500">Loading branches...</span>
      </div>
    );
  }

  if (data.branches.length === 0) {
    return null;
  }

  const currentValue = data.currentBranch?.id.toString() || "all";
  const showAllBranches = data.branches.length > 1;

  return (
    <div className="flex items-center gap-2">
      <label htmlFor="branch-selector" className="text-sm font-medium text-gray-700">
        Branch:
      </label>
      <select
        id="branch-selector"
        value={currentValue}
        onChange={(e) => handleBranchChange(e.target.value)}
        disabled={switching}
        className="px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {showAllBranches && (
          <option value="all">All Branches</option>
        )}
        {data.branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </select>
      {switching && (
        <span className="text-xs text-gray-500">Switching...</span>
      )}
    </div>
  );
}
