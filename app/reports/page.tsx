"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Lead, School, User } from "@/lib/types";

type ReportRow = Lead & {
  interactionCount: number;
  lastInteractionDate: string | null;
  lastInterestLevel: string | null;
  lastCallLevel: string | null;
  lastNextAction: string | null;
  totalCalls: number;
  connectedCalls: number;
  notConnectedCalls: number;
  positiveCount: number;
  warmCount: number;
};

const statusOptions = ["new", "in progress", "closed", "admitted"];
const interestLevelOptions = ["Positive", "Warm", "Cold"];
const callLevelOptions = ["connected", "not_connected", "wrong_number"];

export default function ReportsPage() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [schools, setSchools] = useState<School[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [reportData, setReportData] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    schoolId: "",
    status: "",
    interestLevel: "",
    callLevel: "",
    assignedUserId: "",
    dateFrom: "",
    dateTo: "",
    hasFollowup: ""
  });

  useEffect(() => {
    loadCurrentUser();
    loadSchools();
    loadUsers();
  }, []);

  const loadCurrentUser = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const response = await fetch("/api/auth/me");
      if (response.ok) {
        const data = await response.json();
        setCurrentUser(data.data);
      } else if (response.status === 401) {
        setAuthError("Not authenticated. Please log in.");
        setCurrentUser(null);
      } else {
        setAuthError(`Failed to load user: ${response.status}`);
        setCurrentUser(null);
      }
    } catch (error) {
      setAuthError("Network error loading user");
      setCurrentUser(null);
    } finally {
      setAuthLoading(false);
    }
  };

  const loadSchools = async () => {
    const response = await fetch("/api/schools");
    if (response.ok) {
      const data = await response.json();
      setSchools(data.data || []);
    }
  };

  const loadUsers = async () => {
    const response = await fetch("/api/users");
    if (response.ok) {
      const data = await response.json();
      setUsers(data.data || []);
    }
  };

  const generateReport = async () => {
    setLoading(true);
    
    const params = new URLSearchParams();
    if (filters.schoolId) params.set("schoolId", filters.schoolId);
    if (filters.status) params.set("status", filters.status);
    if (filters.interestLevel) params.set("interestLevel", filters.interestLevel);
    if (filters.callLevel) params.set("callLevel", filters.callLevel);
    if (filters.assignedUserId === "unassigned") {
      params.set("assignedUserId", "null");
    } else if (filters.assignedUserId) {
      params.set("assignedUserId", filters.assignedUserId);
    }
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);
    if (filters.hasFollowup) params.set("hasFollowup", filters.hasFollowup);

    const response = await fetch(`/api/reports/leads?${params.toString()}`);
    if (response.ok) {
      const data = await response.json();
      setReportData(data.data || []);
    }
    setLoading(false);
  };

  const downloadCSV = () => {
    if (reportData.length === 0) return;

    const headers = [
      "ID",
      "Name",
      "Gender",
      "Email",
      "Phone",
      "Parent Name",
      "School",
      "Status",
      "Followup Date",
      "Source of Data",
      "Comments",
      "Assigned To",
      "Assigned Date",
      "Created At",
      "Last Interaction Date",
      "Total Calls",
      "Connected Calls",
      "Not Connected Calls",
      "Positive Interactions",
      "Warm Interactions",
      "Last Interest Level",
      "Last Call Level",
      "Last Next Action"
    ];

    const rows = reportData.map((row) => [
      row.id,
      row.name,
      row.gender || "",
      row.email || "",
      row.phone || "",
      row.parentName || "",
      row.schoolName || "",
      row.status,
      row.followupDate || "",
      row.sourceOfData || "",
      row.comments || "",
      users.find((u) => u.id === row.assignedUserId)?.name || "Unassigned",
      row.assignedDate || "",
      new Date(row.createdAt).toLocaleDateString(),
      row.lastInteractionDate ? new Date(row.lastInteractionDate).toLocaleDateString() : "",
      row.totalCalls,
      row.connectedCalls,
      row.notConnectedCalls,
      row.positiveCount,
      row.warmCount,
      row.lastInterestLevel || "",
      row.lastCallLevel || "",
      row.lastNextAction || ""
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      )
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `leads-report-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const clearFilters = () => {
    setFilters({
      schoolId: "",
      status: "",
      interestLevel: "",
      callLevel: "",
      assignedUserId: "",
      dateFrom: "",
      dateTo: "",
      hasFollowup: ""
    });
    setReportData([]);
  };

  if (authLoading) {
    return <div className="container"><p>Loading...</p></div>;
  }

  if (authError) {
    return (
      <div className="container">
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <p style={{ color: "#e74c3c" }}>{authError}</p>
          <button
            className="primary"
            onClick={() => window.location.href = "/login"}
            style={{ marginTop: 16 }}
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="container">
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <p>Not logged in</p>
          <button
            className="primary"
            onClick={() => window.location.href = "/login"}
            style={{ marginTop: 16 }}
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="actions" style={{ marginBottom: 16 }}>
        <Link href="/leads" className="chip light">
          ← Back to Leads
        </Link>
      </div>

      <h1>Leads Report</h1>
      <p className="muted">
        Filter leads by various criteria and download as CSV for Excel analysis.
      </p>

      <div className="card" style={{ marginBottom: 24 }}>
        <h3 style={{ marginBottom: 16 }}>Filters</h3>
        <div className="grid grid-4" style={{ marginBottom: 16, gap: 12 }}>
          <div>
            <label>School</label>
            <select
              value={filters.schoolId}
              onChange={(e) => setFilters((prev) => ({ ...prev, schoolId: e.target.value }))}
            >
              <option value="">All schools</option>
              {schools.map((school) => (
                <option key={school.id} value={String(school.id)}>
                  {school.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Status</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
            >
              <option value="">All statuses</option>
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {status.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Interest Level</label>
            <select
              value={filters.interestLevel}
              onChange={(e) => setFilters((prev) => ({ ...prev, interestLevel: e.target.value }))}
            >
              <option value="">All</option>
              {interestLevelOptions.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Call Level</label>
            <select
              value={filters.callLevel}
              onChange={(e) => setFilters((prev) => ({ ...prev, callLevel: e.target.value }))}
            >
              <option value="">All</option>
              {callLevelOptions.map((level) => (
                <option key={level} value={level}>
                  {level.replace("_", " ")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Assigned To</label>
            <select
              value={filters.assignedUserId}
              onChange={(e) => setFilters((prev) => ({ ...prev, assignedUserId: e.target.value }))}
            >
              <option value="">All users</option>
              <option value="unassigned">— Unassigned —</option>
              {users.map((user) => (
                <option key={user.id} value={String(user.id)}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Date From</label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateFrom: e.target.value }))}
            />
          </div>
          <div>
            <label>Date To</label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateTo: e.target.value }))}
            />
          </div>
          <div>
            <label>Has Followup</label>
            <select
              value={filters.hasFollowup}
              onChange={(e) => setFilters((prev) => ({ ...prev, hasFollowup: e.target.value }))}
            >
              <option value="">All</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </div>
        </div>
        <div className="actions">
          <button className="primary" onClick={generateReport} disabled={loading}>
            {loading ? "Generating..." : "Generate Report"}
          </button>
          <button className="secondary" onClick={clearFilters}>
            Clear Filters
          </button>
          {reportData.length > 0 && (
            <button className="secondary" onClick={downloadCSV}>
              Download CSV ({reportData.length} rows)
            </button>
          )}
        </div>
      </div>

      {reportData.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: 16 }}>
            Report Results ({reportData.length} leads)
          </h3>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>School</th>
                  <th>Status</th>
                  <th>Assigned To</th>
                  <th>Total Calls</th>
                  <th>Connected</th>
                  <th>Not Connected</th>
                  <th>Positive</th>
                  <th>Warm</th>
                  <th>Last Interest</th>
                  <th>Last Call</th>
                  <th>Followup Date</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {reportData.map((row) => (
                  <tr key={row.id}>
                    <td>{row.id}</td>
                    <td>
                      <strong>{row.name}</strong>
                      <br />
                      <small className="muted">{row.phone}</small>
                    </td>
                    <td>{row.schoolName || "—"}</td>
                    <td>
                      <span className={`status-pill status-${row.status}`}>
                        {row.status}
                      </span>
                    </td>
                    <td>
                      {users.find((u) => u.id === row.assignedUserId)?.name || "—"}
                    </td>
                    <td>{row.totalCalls}</td>
                    <td>{row.connectedCalls}</td>
                    <td>{row.notConnectedCalls}</td>
                    <td>{row.positiveCount}</td>
                    <td>{row.warmCount}</td>
                    <td>{row.lastInterestLevel || "—"}</td>
                    <td>{row.lastCallLevel || "—"}</td>
                    <td>{row.followupDate || "—"}</td>
                    <td>{new Date(row.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {reportData.length === 0 && !loading && (
        <div className="card">
          <p className="muted">Click "Generate Report" to see results</p>
        </div>
      )}
    </div>
  );
}
