"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type StaffSummary = {
  staff_id: number;
  staff_name: string;
  staff_email: string;
  delayed_followups_count: number;
  oldest_delayed_date: string;
  newest_delayed_date: string;
  max_days_overdue: number;
};

type DelayedLead = {
  lead_id: number;
  student_name: string;
  parent_name: string | null;
  phone: string | null;
  school_name: string | null;
  school_id: number | null;
  followup_date: string;
  days_overdue: number;
  staff_id: number;
  assigned_to: string;
  staff_email: string;
  comments: string | null;
  last_interaction_date: string | null;
  days_since_last_interaction: number | null;
};

type School = {
  id: number;
  name: string;
};

export default function DelayedFollowupsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<StaffSummary[]>([]);
  const [detailedLeads, setDetailedLeads] = useState<DelayedLead[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<number | null>(null);
  const [selectedStaffName, setSelectedStaffName] = useState<string>("");
  const [filters, setFilters] = useState({
    schoolId: "",
    minDaysOverdue: "",
    maxDaysOverdue: ""
  });

  useEffect(() => {
    loadSummary();
    loadSchools();
  }, []);

  const loadSummary = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/reports/delayed-followups/summary");
      if (!response.ok) {
        if (response.status === 401) {
          router.push("/");
          return;
        }
        throw new Error("Failed to load delayed followups summary");
      }
      const payload = await response.json();
      setSummary(payload.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const loadSchools = async () => {
    try {
      const response = await fetch("/api/schools");
      if (response.ok) {
        const payload = await response.json();
        setSchools(payload.data || []);
      }
    } catch (err) {
      console.error("Failed to load schools:", err);
    }
  };

  const loadDetailedLeads = async (staffId: number, staffName: string) => {
    setLoading(true);
    setError(null);
    setSelectedStaffId(staffId);
    setSelectedStaffName(staffName);
    setFilters({ schoolId: "", minDaysOverdue: "", maxDaysOverdue: "" });
    
    try {
      const params = new URLSearchParams({ staffId: String(staffId) });
      const url = `/api/reports/delayed-followups/detail?${params}`;
      console.log('Fetching detailed leads:', url);
      
      const response = await fetch(url);
      if (!response.ok) {
        const errorText = await response.text();
        console.error('API error:', response.status, errorText);
        throw new Error("Failed to load detailed leads");
      }
      const payload = await response.json();
      console.log('Detailed leads response:', payload);
      console.log('Number of leads:', payload.data?.length || 0);
      setDetailedLeads(payload.data || []);
    } catch (err) {
      console.error('Error loading detailed leads:', err);
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = async () => {
    if (!selectedStaffId) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const params = new URLSearchParams({ staffId: String(selectedStaffId) });
      if (filters.schoolId) params.set("schoolId", filters.schoolId);
      if (filters.minDaysOverdue) params.set("minDaysOverdue", filters.minDaysOverdue);
      if (filters.maxDaysOverdue) params.set("maxDaysOverdue", filters.maxDaysOverdue);
      
      const response = await fetch(`/api/reports/delayed-followups/detail?${params}`);
      if (!response.ok) {
        throw new Error("Failed to load detailed leads");
      }
      const payload = await response.json();
      setDetailedLeads(payload.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const clearSelection = () => {
    setSelectedStaffId(null);
    setSelectedStaffName("");
    setDetailedLeads([]);
    setFilters({ schoolId: "", minDaysOverdue: "", maxDaysOverdue: "" });
  };

  const downloadCSV = () => {
    if (detailedLeads.length === 0) return;

    const headers = [
      "Lead ID",
      "Student Name",
      "Parent Name",
      "Phone",
      "School",
      "Follow-up Date",
      "Days Overdue",
      "Assigned To",
      "Comments",
      "Last Interaction",
      "Days Since Last Contact"
    ];

    const rows = detailedLeads.map((lead) => [
      lead.lead_id,
      lead.student_name,
      lead.parent_name || "",
      lead.phone || "",
      lead.school_name || "",
      lead.followup_date,
      lead.days_overdue,
      lead.assigned_to,
      lead.comments || "",
      lead.last_interaction_date || "",
      lead.days_since_last_interaction || ""
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `delayed-followups-${selectedStaffName.replace(/\s+/g, "-")}-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="portal-page">
      <div className="portal-topbar">
        <div className="portal-logo">
          <div className="portal-mark">
            <img src="/images/logo.png" alt="Logo" style={{ width: "100%", height: "100%" }} />
          </div>
          <div>
            <div className="portal-title">Delayed Follow-ups Report</div>
            <div className="portal-subtitle">Track overdue lead follow-ups by staff</div>
          </div>
        </div>
        <div className="portal-topnav">
          <Link href="/leads">Leads</Link>
          <Link href="/users">Users</Link>
          <Link href="/reports/eod">EOD Report</Link>
          <Link href="/admin/sql">SQL Console</Link>
          <Link href="/assignments">Assignments</Link>
        </div>
      </div>

      <main>
        <div className="grid" style={{ gap: 24 }}>
          {/* Staff Summary Section */}
          <div className="card">
            <div className="actions" style={{ justifyContent: "space-between", marginBottom: 16 }}>
              <h2 style={{ margin: 0 }}>Staff Delayed Follow-ups Summary</h2>
              <span className="pill">{loading ? "Loading..." : "Ready"}</span>
            </div>

            {error && (
              <div style={{ padding: 12, background: "#fee", borderRadius: 8, marginBottom: 16 }}>
                <p style={{ color: "#c00", margin: 0 }}>{error}</p>
              </div>
            )}

            {summary.length === 0 && !loading && (
              <p className="muted">No delayed follow-ups found. Great job!</p>
            )}

            {summary.length > 0 && (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Staff Name</th>
                      <th>Email</th>
                      <th>Delayed Count</th>
                      <th>Max Days Overdue</th>
                      <th>Oldest Date</th>
                      <th>Newest Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.map((staff) => (
                      <tr key={staff.staff_id}>
                        <td>
                          <button
                            type="button"
                            onClick={() => loadDetailedLeads(staff.staff_id, staff.staff_name)}
                            style={{
                              background: "none",
                              border: "none",
                              color: "#4f46e5",
                              textDecoration: "underline",
                              cursor: "pointer",
                              fontWeight: 600,
                              padding: 0
                            }}
                          >
                            {staff.staff_name}
                          </button>
                        </td>
                        <td>{staff.staff_email}</td>
                        <td>
                          <span className="pill" style={{ background: "#fee", color: "#c00" }}>
                            {staff.delayed_followups_count}
                          </span>
                        </td>
                        <td>
                          <span className="pill" style={{ background: "#fef3c7", color: "#92400e" }}>
                            {staff.max_days_overdue} days
                          </span>
                        </td>
                        <td>{staff.oldest_delayed_date}</td>
                        <td>{staff.newest_delayed_date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Detailed Leads Section */}
          {selectedStaffId && (
            <div className="card">
              <div className="actions" style={{ justifyContent: "space-between", marginBottom: 16 }}>
                <div>
                  <h2 style={{ margin: 0 }}>
                    Delayed Leads for {selectedStaffName}
                  </h2>
                  <p className="muted" style={{ marginTop: 4 }}>
                    {detailedLeads.length} lead{detailedLeads.length !== 1 ? "s" : ""} with overdue follow-ups
                  </p>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {detailedLeads.length > 0 && (
                    <button type="button" className="secondary" onClick={downloadCSV}>
                      Download CSV
                    </button>
                  )}
                  <button type="button" className="secondary" onClick={clearSelection}>
                    Back to Summary
                  </button>
                </div>
              </div>

              {/* Filters */}
              <details open style={{ marginBottom: 16 }}>
                <summary style={{ cursor: "pointer", fontWeight: 600, marginBottom: 12 }}>
                  Filters
                </summary>
                <div className="grid grid-3" style={{ gap: 12 }}>
                  <div>
                    <label>School</label>
                    <select
                      value={filters.schoolId}
                      onChange={(e) => setFilters({ ...filters, schoolId: e.target.value })}
                    >
                      <option value="">All schools</option>
                      {schools.map((school) => (
                        <option key={school.id} value={school.id}>
                          {school.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>Min Days Overdue</label>
                    <input
                      type="number"
                      placeholder="e.g., 7"
                      value={filters.minDaysOverdue}
                      onChange={(e) => setFilters({ ...filters, minDaysOverdue: e.target.value })}
                    />
                  </div>
                  <div>
                    <label>Max Days Overdue</label>
                    <input
                      type="number"
                      placeholder="e.g., 30"
                      value={filters.maxDaysOverdue}
                      onChange={(e) => setFilters({ ...filters, maxDaysOverdue: e.target.value })}
                    />
                  </div>
                </div>
                <div className="actions" style={{ marginTop: 12 }}>
                  <button type="button" className="primary" onClick={applyFilters}>
                    Apply Filters
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setFilters({ schoolId: "", minDaysOverdue: "", maxDaysOverdue: "" });
                      loadDetailedLeads(selectedStaffId, selectedStaffName);
                    }}
                  >
                    Clear Filters
                  </button>
                </div>
              </details>

              {detailedLeads.length === 0 && !loading && (
                <p className="muted">No delayed leads found with current filters.</p>
              )}

              {detailedLeads.length > 0 && (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Student Name</th>
                        <th>Parent Name</th>
                        <th>Phone</th>
                        <th>School</th>
                        <th>Follow-up Date</th>
                        <th>Days Overdue</th>
                        <th>Last Contact</th>
                        <th>Days Since Contact</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailedLeads.map((lead) => (
                        <tr key={lead.lead_id}>
                          <td style={{ fontWeight: 600 }}>{lead.student_name}</td>
                          <td>{lead.parent_name || "—"}</td>
                          <td>{lead.phone || "—"}</td>
                          <td>{lead.school_name || "—"}</td>
                          <td>{lead.followup_date}</td>
                          <td>
                            <span
                              className="pill"
                              style={{
                                background:
                                  lead.days_overdue > 30
                                    ? "#fee"
                                    : lead.days_overdue > 14
                                      ? "#fef3c7"
                                      : "#fef9c3",
                                color:
                                  lead.days_overdue > 30
                                    ? "#c00"
                                    : lead.days_overdue > 14
                                      ? "#92400e"
                                      : "#854d0e"
                              }}
                            >
                              {lead.days_overdue} days
                            </span>
                          </td>
                          <td>
                            {lead.last_interaction_date
                              ? new Date(lead.last_interaction_date).toLocaleDateString()
                              : "Never"}
                          </td>
                          <td>
                            {lead.days_since_last_interaction !== null
                              ? `${lead.days_since_last_interaction} days`
                              : "—"}
                          </td>
                          <td>
                            <Link href={`/leads/${lead.lead_id}`} className="chip">
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
