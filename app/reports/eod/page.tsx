"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";
import type { School, User } from "@/lib/types";

type ReportResponse = {
  date: string;
  schoolId?: number | null;
  userId?: number | null;
  totalLeads: number;
  positives: number;
  warmLeads: number;
  notLifting: number;
  notInterested: number;
  campusVisits: number;
  wrongNo: number;
};

type RawInteraction = {
  id: number;
  leadId: number;
  leadName: string;
  parentName: string | null;
  phone: string | null;
  schoolName: string | null;
  leadStatus: string;
  userName: string | null;
  type: string;
  notes: string;
  callLevel: string | null;
  connectedOption: string | null;
  stream: string | null;
  interestLevel: string | null;
  nextAction: string | null;
  followupDate: string | null;
  remarks: string | null;
  notInterestedReason: string | null;
  createdAt: string;
};

type StaffSummary = {
  staffName: string;
  uniqueLeads: number;
  connected: number;
  notConnected: number;
  wrongNumber: number;
  noData: number;
  positive: number;
  warm: number;
  walkIns: number;
};

const getIstToday = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export default function EodReportPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [schools, setSchools] = useState<School[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [filters, setFilters] = useState({
    date: getIstToday(),
    assignedDate: "",
    schoolId: "",
    userId: ""
  });
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [rawRows, setRawRows] = useState<RawInteraction[]>([]);
  const [staffSummary, setStaffSummary] = useState<StaffSummary[]>([]);
  const [rawLoading, setRawLoading] = useState(false);
  const [staffLoading, setStaffLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rawError, setRawError] = useState<string | null>(null);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [rawFilter, setRawFilter] = useState<{
    staffName?: string;
    column?: string;
  } | null>(null);

  const counselorUsers = useMemo(
    () => users.filter((user) => user.role === "staff"),
    [users]
  );
  const selectedSchoolName = useMemo(() => {
    const schoolId = filters.schoolId ? Number(filters.schoolId) : report?.schoolId;
    if (!schoolId) return "All schools";
    return schools.find((school) => school.id === schoolId)?.name ?? "All schools";
  }, [filters.schoolId, report?.schoolId, schools]);
  const selectedTelecallerName = useMemo(() => {
    const userId = filters.userId ? Number(filters.userId) : report?.userId;
    if (!userId) return "All telecallers";
    return users.find((user) => user.id === userId)?.name ?? "All telecallers";
  }, [filters.userId, report?.userId, users]);

  const filteredRawRows = useMemo(() => {
    if (!rawFilter) return rawRows;
    return rawRows.filter((row) => {
      if (rawFilter.staffName && row.userName !== rawFilter.staffName) return false;
      if (rawFilter.column === "connected" && row.callLevel !== "connected") return false;
      if (rawFilter.column === "notConnected" && row.callLevel !== "not_connected") return false;
      if (rawFilter.column === "wrongNumber" && row.callLevel !== "wrong_number") return false;
      if (rawFilter.column === "noData" && row.callLevel) return false;
      if (rawFilter.column === "positive" && row.interestLevel !== "Positive") return false;
      if (rawFilter.column === "warm" && row.interestLevel !== "Warm") return false;
      if (rawFilter.column === "walkIns" && row.nextAction !== "Walk in") return false;
      if (rawFilter.column === "leads") return true;
      return true;
    });
  }, [rawRows, rawFilter]);

  const loadFilters = async () => {
    const [schoolsResponse, usersResponse] = await Promise.all([
      fetch("/api/schools"),
      fetch("/api/users")
    ]);

    if (schoolsResponse.ok) {
      const payload = await readJson<{ data?: School[] }>(schoolsResponse);
      setSchools(payload?.data ?? []);
    }

    if (usersResponse.ok) {
      const payload = await readJson<{ data?: User[] }>(usersResponse);
      setUsers(payload?.data ?? []);
    }
  };

  const loadReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("date", filters.date);
      if (filters.schoolId) params.set("schoolId", filters.schoolId);
      if (filters.userId) params.set("userId", filters.userId);
      params.set("timeZone", "Asia/Kolkata");

      const response = await fetch(`/api/reports/eod?${params.toString()}`);
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to load report");
      }
      const payload = await readJson<{ data?: ReportResponse }>(response);
      setReport(payload?.data ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  const loadRaw = async () => {
    setRawLoading(true);
    setRawError(null);
    try {
      const params = new URLSearchParams();
      params.set("date", filters.date);
      if (filters.schoolId) params.set("schoolId", filters.schoolId);
      if (filters.userId) params.set("userId", filters.userId);
      params.set("timeZone", "Asia/Kolkata");

      const response = await fetch(`/api/reports/eod/raw?${params.toString()}`);
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to load raw data");
      }
      const payload = await readJson<{ data?: RawInteraction[] }>(response);
      setRawRows(payload?.data ?? []);
    } catch (err) {
      setRawError(err instanceof Error ? err.message : "Unknown error");
      setRawRows([]);
    } finally {
      setRawLoading(false);
    }
  };

  const loadStaffSummary = async () => {
    setStaffLoading(true);
    setStaffError(null);
    try {
      const params = new URLSearchParams();
      params.set("date", filters.date);
      if (filters.assignedDate) params.set("assignedDate", filters.assignedDate);
      if (filters.schoolId) params.set("schoolId", filters.schoolId);
      if (filters.userId) params.set("userId", filters.userId);
      params.set("timeZone", "Asia/Kolkata");

      const response = await fetch(`/api/reports/staff-summary?${params.toString()}`);
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to load staff summary");
      }
      const payload = await readJson<{ data?: StaffSummary[] }>(response);
      setStaffSummary(payload?.data ?? []);
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : "Unknown error");
      setStaffSummary([]);
    } finally {
      setStaffLoading(false);
    }
  };

  const handleRefresh = () => {
    loadReport();
    loadRaw();
    loadStaffSummary();
  };

  const handleReset = () => {
    setFilters({ date: getIstToday(), assignedDate: "", schoolId: "", userId: "" });
    setReport(null);
    setRawRows([]);
    setStaffSummary([]);
  };

  const downloadCsv = () => {
    if (!rawRows.length) {
      return;
    }
    const headers = [
      "createdAt",
      "leadId",
      "leadName",
      "parentName",
      "phone",
      "schoolName",
      "leadStatus",
      "telecaller",
      "type",
      "callLevel",
      "connectedOption",
      "stream",
      "interestLevel",
      "nextAction",
      "followupDate",
      "remarks",
      "notInterestedReason",
      "notes"
    ];
    const rows = rawRows.map((row) => [
      row.createdAt,
      row.leadId,
      row.leadName,
      row.parentName ?? "",
      row.phone ?? "",
      row.schoolName ?? "",
      row.leadStatus ?? "",
      row.userName ?? "",
      row.type,
      row.callLevel ?? "",
      row.connectedOption ?? "",
      row.stream ?? "",
      row.interestLevel ?? "",
      row.nextAction ?? "",
      row.followupDate ?? "",
      row.remarks ?? "",
      row.notInterestedReason ?? "",
      row.notes ?? ""
    ]);
    const csv = [headers, ...rows]
      .map((cells) =>
        cells
          .map((cell) => {
            const value = String(cell ?? "");
            return `"${value.replace(/"/g, '""')}"`;
          })
          .join(",")
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `eod-raw-${filters.date || report?.date || "report"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
    if (!currentUser || !isAdmin) {
      return;
    }
    loadFilters();
    loadReport();
    loadRaw();
    loadStaffSummary();
  }, [currentUser]);

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="actions spread">
        <div>
          <h1 className="page-title">EOD Report</h1>
          <p className="page-subtitle">
            Daily activity from telecaller interactions
          </p>
        </div>
        <div className="actions">
          <Link className="chip" href="/leads">
            Dashboard
          </Link>
          <Link className="chip" href="/leads">
            Leads
          </Link>
          <Link className="chip" href="/reports/delayed-followups">
            Delayed Follow-ups
          </Link>
          <Link className="chip" href="/admin/sql">
            SQL Console
          </Link>
          <Link className="chip" href="/users">
            Users
          </Link>
        </div>
      </div>

      {!currentUser ? (
        <AuthCard auth={auth} />
      ) : currentUser.role !== "super_admin" && currentUser.role !== "branch_admin" ? (
        <div className="card muted">Admins only.</div>
      ) : (
        <>
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Filters</h2>
            <div className="grid grid-2">
              <div>
                <label>Interaction Date (IST)</label>
                <input
                  type="date"
                  value={filters.date}
                  onChange={(event) =>
                    setFilters((prev) => ({ ...prev, date: event.target.value }))
                  }
                />
              </div>
              <div>
                <label>Assigned Date (optional)</label>
                <input
                  type="date"
                  value={filters.assignedDate}
                  onChange={(event) =>
                    setFilters((prev) => ({ ...prev, assignedDate: event.target.value }))
                  }
                />
              </div>
            </div>
            <div className="grid grid-2" style={{ marginTop: 16 }}>
              <div>
                <label>School</label>
                <select
                  value={filters.schoolId}
                  onChange={(event) =>
                    setFilters((prev) => ({
                      ...prev,
                      schoolId: event.target.value
                    }))
                  }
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
                <label>Telecaller</label>
                <select
                  value={filters.userId}
                  onChange={(event) =>
                    setFilters((prev) => ({
                      ...prev,
                      userId: event.target.value
                    }))
                  }
                >
                  <option value="">All telecallers</option>
                  {counselorUsers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="actions">
              <button className="primary" type="button" onClick={handleRefresh}>
                Refresh report
              </button>
              <button
                className="secondary"
                type="button"
                onClick={handleReset}
              >
                Reset
              </button>
              <button className="secondary" type="button" onClick={auth.handleLogout}>
                Logout
              </button>
            </div>
            {error && <p className="muted">{error}</p>}
            {rawError && <p className="muted">{rawError}</p>}
            {staffError && <p className="muted">{staffError}</p>}
          </div>

          <div className="card">
            <div className="actions" style={{ justifyContent: "space-between" }}>
              <div>
                <h2 style={{ marginTop: 0 }}>Call Summary</h2>
                <p className="muted" style={{ marginBottom: 12 }}>
                  EOD Call Summary
                </p>
              </div>
              {staffSummary.length > 0 && (
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    const totalLeads = staffSummary.reduce((sum, r) => sum + r.uniqueLeads, 0);
                    const totalConnected = staffSummary.reduce((sum, r) => sum + r.connected, 0);
                    const totalPositive = staffSummary.reduce((sum, r) => sum + r.positive, 0);
                    const totalWarm = staffSummary.reduce((sum, r) => sum + r.warm, 0);
                    const totalWalkIns = staffSummary.reduce((sum, r) => sum + r.walkIns, 0);
                    const totalNoData = staffSummary.reduce((sum, r) => sum + r.noData, 0);

                    const lines = [`Total Leads: ${totalLeads}`];
                    for (const row of staffSummary) {
                      lines.push("");
                      lines.push(`👤 ${row.staffName}`);
                      lines.push(`• Calls Made: ${row.uniqueLeads}`);
                      lines.push(`• Connected: ${row.connected}`);
                      lines.push(`• Positive: ${row.positive}`);
                      lines.push(`• Warm: ${row.warm}`);
                      lines.push(`• Walk-ins: ${row.walkIns}`);
                      lines.push(`• No Data: ${row.noData}`);
                    }
                    lines.push("");
                    lines.push("🚀 Total Summary");
                    lines.push(`• Total Connected: ${totalConnected}`);
                    lines.push(`• Total Positive: ${totalPositive}`);
                    lines.push(`• Total Warm: ${totalWarm}`);
                    lines.push(`• Total Walk-ins: ${totalWalkIns}`);
                    lines.push(`• Total No Data: ${totalNoData}`);

                    navigator.clipboard.writeText(lines.join("\n"));
                  }}
                >
                  Copy for WhatsApp
                </button>
              )}
            </div>
            {staffLoading ? (
              <p className="muted">Loading summary...</p>
            ) : staffSummary.length === 0 ? (
              <p className="muted">No data for this date.</p>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Telecaller</th>
                      <th>Leads</th>
                      <th>Connected</th>
                      <th>Not Connected</th>
                      <th>Wrong No.</th>
                      <th>No Data</th>
                      <th>Positive</th>
                      <th>Warm</th>
                      <th>Walk-ins</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffSummary.map((row) => (
                      <tr key={row.staffName}>
                        <td>{row.staffName}</td>
                        <td>
                          <a href="#raw-interactions" onClick={() => setRawFilter({ staffName: row.staffName, column: "leads" })} style={{ color: "var(--primary)", cursor: "pointer" }}>
                            {row.uniqueLeads}
                          </a>
                        </td>
                        <td>
                          <a href="#raw-interactions" onClick={() => setRawFilter({ staffName: row.staffName, column: "connected" })} style={{ color: "var(--primary)", cursor: "pointer" }}>
                            {row.connected}
                          </a>
                        </td>
                        <td>
                          <a href="#raw-interactions" onClick={() => setRawFilter({ staffName: row.staffName, column: "notConnected" })} style={{ color: "var(--primary)", cursor: "pointer" }}>
                            {row.notConnected}
                          </a>
                        </td>
                        <td>
                          <a href="#raw-interactions" onClick={() => setRawFilter({ staffName: row.staffName, column: "wrongNumber" })} style={{ color: "var(--primary)", cursor: "pointer" }}>
                            {row.wrongNumber}
                          </a>
                        </td>
                        <td>
                          <a href="#raw-interactions" onClick={() => setRawFilter({ staffName: row.staffName, column: "noData" })} style={{ color: "var(--primary)", cursor: "pointer" }}>
                            {row.noData}
                          </a>
                        </td>
                        <td>
                          <a href="#raw-interactions" onClick={() => setRawFilter({ staffName: row.staffName, column: "positive" })} style={{ color: "var(--primary)", cursor: "pointer" }}>
                            {row.positive}
                          </a>
                        </td>
                        <td>
                          <a href="#raw-interactions" onClick={() => setRawFilter({ staffName: row.staffName, column: "warm" })} style={{ color: "var(--primary)", cursor: "pointer" }}>
                            {row.warm}
                          </a>
                        </td>
                        <td>
                          <a href="#raw-interactions" onClick={() => setRawFilter({ staffName: row.staffName, column: "walkIns" })} style={{ color: "var(--primary)", cursor: "pointer" }}>
                            {row.walkIns}
                          </a>
                        </td>
                      </tr>
                    ))}
                    <tr style={{ fontWeight: "bold", borderTop: "2px solid var(--border)" }}>
                      <td>Total</td>
                      <td>{staffSummary.reduce((sum, r) => sum + r.uniqueLeads, 0)}</td>
                      <td>{staffSummary.reduce((sum, r) => sum + r.connected, 0)}</td>
                      <td>{staffSummary.reduce((sum, r) => sum + r.notConnected, 0)}</td>
                      <td>{staffSummary.reduce((sum, r) => sum + r.wrongNumber, 0)}</td>
                      <td>{staffSummary.reduce((sum, r) => sum + r.noData, 0)}</td>
                      <td>{staffSummary.reduce((sum, r) => sum + r.positive, 0)}</td>
                      <td>{staffSummary.reduce((sum, r) => sum + r.warm, 0)}</td>
                      <td>{staffSummary.reduce((sum, r) => sum + r.walkIns, 0)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card" id="raw-interactions">
            <div className="actions" style={{ justifyContent: "space-between" }}>
              <div>
                <h2 style={{ margin: 0 }}>Raw interactions</h2>
                <p className="muted" style={{ marginTop: 4 }}>
                  {filteredRawRows.length} rows
                  {rawFilter && (
                    <>
                      {" "}(filtered: {rawFilter.staffName}{rawFilter.column && rawFilter.column !== "leads" ? ` - ${rawFilter.column}` : ""})
                      <button
                        type="button"
                        onClick={() => setRawFilter(null)}
                        style={{ marginLeft: 8, padding: "2px 8px", fontSize: 12 }}
                      >
                        Clear
                      </button>
                    </>
                  )}
                </p>
              </div>
              <div className="actions">
                <button
                  className="secondary"
                  type="button"
                  onClick={downloadCsv}
                  disabled={!rawRows.length}
                >
                  Download CSV
                </button>
              </div>
            </div>
            {rawLoading ? (
              <p className="muted">Loading raw data...</p>
            ) : filteredRawRows.length === 0 ? (
              <p className="muted">No interactions found{rawFilter ? " for this filter" : " for this date"}.</p>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Lead</th>
                      <th>Parent</th>
                      <th>Phone</th>
                      <th>School</th>
                      <th>Telecaller</th>
                      <th>Status</th>
                      <th>Call</th>
                      <th>Interest</th>
                      <th>Next action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRawRows.map((row) => (
                      <tr key={row.id}>
                        <td>
                          {new Date(row.createdAt).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                            hour: "2-digit",
                            minute: "2-digit"
                          })}
                        </td>
                        <td>
                          <a href={`/leads/${row.leadId}`} style={{ color: "var(--primary)" }}>
                            {row.leadName}
                          </a>
                        </td>
                        <td>{row.parentName ?? "—"}</td>
                        <td>{row.phone ?? "—"}</td>
                        <td>{row.schoolName ?? "—"}</td>
                        <td>{row.userName ?? "—"}</td>
                        <td>{row.leadStatus}</td>
                        <td>{row.callLevel ?? row.connectedOption ?? "—"}</td>
                        <td>{row.interestLevel ?? "—"}</td>
                        <td>{row.nextAction ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
