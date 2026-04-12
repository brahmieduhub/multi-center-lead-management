"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/use-auth";
import type { LeadStatus, School, User } from "@/lib/types";

type AssignmentResult = {
  totalLeads: number;
  assigned: number;
  perCounselor: Array<{ id: number; count: number }>;
};

const statusOptions: LeadStatus[] = ["new", "in progress", "closed", "admitted"];

export default function AssignmentsPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [schools, setSchools] = useState<School[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [filters, setFilters] = useState({
    schoolId: "",
    status: "",
    assignmentStatus: "all",
    skipPositiveInteractions: false,
    skipClosedStatus: false
  });
  const [selectedCounselors, setSelectedCounselors] = useState<number[]>([]);
  const [dateOptions, setDateOptions] = useState({
    today: false,
    tomorrow: false,
    dayAfter: false,
    custom1: "",
    custom2: ""
  });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AssignmentResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const counselorUsers = useMemo(
    () => users.filter((user) => user.role === "staff"),
    [users]
  );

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

  useEffect(() => {
    const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
    if (!currentUser || !isAdmin) {
      return;
    }
    loadFilters();
  }, [currentUser]);

  const toggleCounselor = (id: number) => {
    setSelectedCounselors((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const getDateString = (daysFromNow: number) => {
    const date = new Date();
    date.setDate(date.getDate() + daysFromNow);
    return date.toISOString().slice(0, 10);
  };

  const formatDateDisplay = (daysFromNow: number) => {
    const date = new Date();
    date.setDate(date.getDate() + daysFromNow);
    const day = date.getDate().toString().padStart(2, "0");
    const month = date.toLocaleString("en-US", { month: "short" });
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
  };

  const handleAssign = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const assignedDates: string[] = [];
      if (dateOptions.today) assignedDates.push(getDateString(0));
      if (dateOptions.tomorrow) assignedDates.push(getDateString(1));
      if (dateOptions.dayAfter) assignedDates.push(getDateString(2));
      if (dateOptions.custom1) assignedDates.push(dateOptions.custom1);
      if (dateOptions.custom2) assignedDates.push(dateOptions.custom2);

      const response = await fetch("/api/leads/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId: filters.schoolId ? Number(filters.schoolId) : null,
          status: filters.status || null,
          assignmentStatus: filters.assignmentStatus,
          counselorIds: selectedCounselors,
          assignedDates,
          skipPositiveInteractions: filters.skipPositiveInteractions,
          skipClosedStatus: filters.skipClosedStatus
        })
      });
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to assign leads");
      }
      const payload = await readJson<{ data?: AssignmentResult }>(response);
      setResult(payload?.data ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="actions spread">
        <div>
          <h1 className="page-title">Lead Assignment</h1>
          <p className="page-subtitle">Bulk assign by filters</p>
        </div>
        <div className="actions">
          <Link className="chip" href="/leads">
            Leads
          </Link>
          <Link className="chip" href="/reports/eod">
            EOD Report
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
            <div className="grid grid-3">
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
                <label>Status</label>
                <select
                  value={filters.status}
                  onChange={(event) =>
                    setFilters((prev) => ({ ...prev, status: event.target.value }))
                  }
                >
                  <option value="">All</option>
                  {statusOptions.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label>Assignment status</label>
                <select
                  value={filters.assignmentStatus}
                  onChange={(event) =>
                    setFilters((prev) => ({
                      ...prev,
                      assignmentStatus: event.target.value
                    }))
                  }
                >
                  <option value="all">All</option>
                  <option value="assigned">Assigned</option>
                  <option value="unassigned">Unassigned</option>
                </select>
              </div>
            </div>
            <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  type="checkbox"
                  checked={filters.skipPositiveInteractions}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, skipPositiveInteractions: e.target.checked }))
                  }
                />
                Skip leads with any interest level (Positive, Warm, etc.)
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  type="checkbox"
                  checked={filters.skipClosedStatus}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, skipClosedStatus: e.target.checked }))
                  }
                />
                Skip closed status leads
              </label>
            </div>
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Counselors</h2>
            {counselorUsers.length === 0 ? (
              <p className="muted">No counselors found.</p>
            ) : (
              <div className="grid grid-3">
                {counselorUsers.map((user) => (
                  <label key={user.id} className="checkbox">
                    <input
                      type="checkbox"
                      checked={selectedCounselors.includes(user.id)}
                      onChange={() => toggleCounselor(user.id)}
                    />
                    {user.name} ({user.email})
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Assigned Dates</h2>
            <p className="muted" style={{ marginBottom: 12 }}>
              Select one or more dates. Leads will be split equally across selected dates.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
                <input
                  type="checkbox"
                  checked={dateOptions.today}
                  onChange={(e) =>
                    setDateOptions((prev) => ({ ...prev, today: e.target.checked }))
                  }
                />
                Today ({formatDateDisplay(0)})
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
                <input
                  type="checkbox"
                  checked={dateOptions.tomorrow}
                  onChange={(e) =>
                    setDateOptions((prev) => ({ ...prev, tomorrow: e.target.checked }))
                  }
                />
                Tomorrow ({formatDateDisplay(1)})
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
                <input
                  type="checkbox"
                  checked={dateOptions.dayAfter}
                  onChange={(e) =>
                    setDateOptions((prev) => ({ ...prev, dayAfter: e.target.checked }))
                  }
                />
                Day After ({formatDateDisplay(2)})
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
                <input
                  type="checkbox"
                  checked={!!dateOptions.custom1}
                  onChange={(e) =>
                    setDateOptions((prev) => ({
                      ...prev,
                      custom1: e.target.checked ? prev.custom1 || "" : ""
                    }))
                  }
                />
                Custom Date 1
                <input
                  type="date"
                  value={dateOptions.custom1}
                  onChange={(e) =>
                    setDateOptions((prev) => ({ ...prev, custom1: e.target.value }))
                  }
                />
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
                <input
                  type="checkbox"
                  checked={!!dateOptions.custom2}
                  onChange={(e) =>
                    setDateOptions((prev) => ({
                      ...prev,
                      custom2: e.target.checked ? prev.custom2 || "" : ""
                    }))
                  }
                />
                Custom Date 2
                <input
                  type="date"
                  value={dateOptions.custom2}
                  onChange={(e) =>
                    setDateOptions((prev) => ({ ...prev, custom2: e.target.value }))
                  }
                />
              </label>
            </div>
          </div>

          <div className="card">
            <div className="actions">
              <button
                className="primary"
                type="button"
                onClick={handleAssign}
                disabled={loading || selectedCounselors.length === 0}
              >
                {loading ? "Assigning..." : "Assign leads"}
              </button>
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  setFilters({ schoolId: "", status: "", assignmentStatus: "all", skipPositiveInteractions: false, skipClosedStatus: false });
                  setSelectedCounselors([]);
                  setDateOptions({
                    today: false,
                    tomorrow: false,
                    dayAfter: false,
                    custom1: "",
                    custom2: ""
                  });
                  setResult(null);
                  setError(null);
                }}
              >
                Reset
              </button>
              <button className="secondary" type="button" onClick={auth.handleLogout}>
                Logout
              </button>
            </div>
            {error && <p className="muted">{error}</p>}
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Assignment summary</h2>
            {!result ? (
              <p className="muted">No assignments yet.</p>
            ) : (
              <div className="grid" style={{ gap: 12 }}>
                <div>
                  <strong>Total leads assigned:</strong> {result.assigned}
                </div>
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Counselor</th>
                        <th>Assigned</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.perCounselor.map((entry) => {
                        const counselor = counselorUsers.find(
                          (user) => user.id === entry.id
                        );
                        return (
                          <tr key={entry.id}>
                            <td>{counselor?.name ?? entry.id}</td>
                            <td>{entry.count}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
