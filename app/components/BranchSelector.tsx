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

  // Auto-select first branch if none is selected
  useEffect(() => {
    if (data && !data.currentBranch && data.branches.length > 0 && !switching) {
      handleBranchChange(data.branches[0].id.toString());
    }
  }, [data, switching]);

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
        // Re-fetch to get updated currentBranch
        await fetchBranches();
        // Also refresh page data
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
    return <span className="muted" style={{ fontSize: 13 }}>Loading...</span>;
  }

  if (data.branches.length === 0) {
    return null;
  }

  const currentValue = data.currentBranch?.id.toString() || (data.branches[0]?.id.toString() ?? "");

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <label htmlFor="branch-selector" style={{ fontSize: 13, color: "#4b5563", marginBottom: 0 }}>
        Branch:
      </label>
      <select
        id="branch-selector"
        value={currentValue}
        onChange={(e) => handleBranchChange(e.target.value)}
        disabled={switching}
        style={{ width: "auto", padding: "6px 10px", fontSize: 13, borderRadius: 8 }}
      >
        <option value="" disabled>Select branch...</option>
        {data.branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </select>
      {switching && <span className="muted" style={{ fontSize: 12 }}>Switching...</span>}
    </div>
  );
}
