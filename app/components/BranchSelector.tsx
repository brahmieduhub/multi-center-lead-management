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
    return <span style={{ fontSize: 11, color: "#64748b" }}>Loading...</span>;
  }

  if (data.branches.length === 0) {
    return null;
  }

  const currentValue = data.currentBranch?.id.toString() || (data.branches[0]?.id.toString() ?? "");

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <label htmlFor="branch-selector" style={{ fontSize: 11, color: "#94a3b8", marginBottom: 0, whiteSpace: "nowrap" }}>
        Branch:
      </label>
      <select
        id="branch-selector"
        value={currentValue}
        onChange={(e) => handleBranchChange(e.target.value)}
        disabled={switching}
        style={{
          width: "100%",
          padding: "5px 8px",
          fontSize: 12,
          borderRadius: 6,
          background: "rgba(255,255,255,0.1)",
          border: "1px solid rgba(255,255,255,0.15)",
          color: "#e2e8f0",
        }}
      >
        <option value="" disabled>Select branch...</option>
        {data.branches.map((branch) => (
          <option key={branch.id} value={branch.id} style={{ background: "#1a2744" }}>
            {branch.name}
          </option>
        ))}
      </select>
      {switching && <span style={{ fontSize: 11, color: "#94a3b8" }}>...</span>}
    </div>
  );
}
