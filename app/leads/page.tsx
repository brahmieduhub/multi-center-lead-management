"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/use-auth";
import { useIsMobile } from "@/app/components/use-mobile";
import type { CallList, Lead, LeadInput, LeadStatus, School, User } from "@/lib/types";
import type { UserLeadStats } from "@/lib/db";

const emptyForm: LeadInput = {
  schoolId: null,
  name: "",
  gender: undefined,
  phone: "",
  parentName: "",
  status: "new",
  followupDate: "",
  sourceOfData: "",
  comments: "",
  assignedUserId: null
};

const statusOptions: LeadStatus[] = ["new", "in progress", "closed", "admitted"];

const getStatusClass = (status: LeadStatus) => status.replace(" ", "-");

export default function LeadsPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [leads, setLeads] = useState<Lead[]>([]);
  const [form, setForm] = useState<LeadInput>(emptyForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storage, setStorage] = useState<string>("unknown");
  const [databaseInfo, setDatabaseInfo] = useState<any>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [importAssignUserId, setImportAssignUserId] = useState<number | null>(
    null
  );
  const [schools, setSchools] = useState<School[]>([]);
  const [newSchoolName, setNewSchoolName] = useState("");
  const [filters, setFilters] = useState({
    schoolId: "",
    status: "",
    followupDate: ""
  });
  const [staffFilters, setStaffFilters] = useState({
    schoolId: "",
    status: "",
    followupDate: ""
  });
  const [selectedLeadIds, setSelectedLeadIds] = useState<number[]>([]);
  const [bulkAssignUserId, setBulkAssignUserId] = useState<number | null>(null);
  const [bulkAssignDateOptions, setBulkAssignDateOptions] = useState({
    today: false,
    tomorrow: false,
    dayAfter: false,
    custom1: "",
    custom2: ""
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const isMobile = useIsMobile();
  const isStaffMobile = isMobile && currentUser?.role === "staff";
  const [staffStatusFilter, setStaffStatusFilter] = useState<LeadStatus | "all">(
    "all"
  );
  const [staffCallFilter, setStaffCallFilter] = useState<"all" | "connected" | "not_connected" | "closed" | "with_followup">("all");
  const [staffInterestFilter, setStaffInterestFilter] = useState<"all" | "positive" | "warm">("all");
  const [staffSearch, setStaffSearch] = useState("");
  const [staffSchoolFilter, setStaffSchoolFilter] = useState<number | "all">("all");
  const [adminSearch, setAdminSearch] = useState("");
  const [userStats, setUserStats] = useState<UserLeadStats[]>([]);
  const [callLists, setCallLists] = useState<CallList[]>([]);
  const [showCallListModal, setShowCallListModal] = useState(false);
  const [newCallListName, setNewCallListName] = useState("");
  const [selectedCallListId, setSelectedCallListId] = useState<number | null>(null);
  const [replaceCallList, setReplaceCallList] = useState(false);
  const [staffSchools, setStaffSchools] = useState<School[]>([]);

  const loadLeads = async () => {
    if (!currentUser) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      const isAdmin = currentUser.role === "super_admin" || currentUser.role === "branch_admin";
      if (isAdmin) {
        if (filters.schoolId) params.set("schoolId", filters.schoolId);
        if (filters.status) params.set("status", filters.status);
        if (filters.followupDate)
          params.set("followupDate", filters.followupDate);
      } else if (currentUser.role === "staff" && !isMobile) {
        if (staffFilters.schoolId) params.set("schoolId", staffFilters.schoolId);
        if (staffFilters.status) params.set("status", staffFilters.status);
        if (staffFilters.followupDate)
          params.set("followupDate", staffFilters.followupDate);
      } else if (currentUser.role === "staff" && isMobile) {
        // Staff mobile filters
        if (staffStatusFilter !== "all") params.set("status", staffStatusFilter);
        if (staffCallFilter !== "all") params.set("callFilter", staffCallFilter);
        if (staffInterestFilter !== "all") params.set("interestFilter", staffInterestFilter);
        if (staffSchoolFilter !== "all") params.set("schoolId", String(staffSchoolFilter));
        if (staffSearch.trim()) params.set("search", staffSearch.trim());
      }
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));

      const response = await fetch(`/api/leads?${params.toString()}`);
      if (!response.ok) {
        throw new Error("Failed to load leads");
      }
      const payload = await readJson<{
        data?: Lead[];
        total?: number;
        storage?: string;
        databaseInfo?: any;
        error?: string;
      }>(response);
      
      if (payload?.error) {
        throw new Error(payload.error);
      }
      
      setLeads(payload?.data ?? []);
      setTotal(payload?.total ?? 0);
      setStorage(payload?.storage ?? "unknown");
      setDatabaseInfo(payload?.databaseInfo ?? null);
      
      // Debug logging
      console.log("API Response:", { 
        hasData: !!payload?.data, 
        total: payload?.total, 
        storage: payload?.storage,
        databaseInfo: payload?.databaseInfo,
        leadsCount: payload?.data?.length 
      });
    } catch (err) {
      console.error("Load leads error:", err);
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
    if (!currentUser || !isAdmin) {
      return;
    }
    const response = await fetch("/api/users");
    if (!response.ok) {
      return;
    }
    const payload = await readJson<{ data?: User[] }>(response);
    setUsers(payload?.data ?? []);
  };

  const loadUserStats = async () => {
    const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
    if (!currentUser || !isAdmin) {
      return;
    }
    const response = await fetch("/api/leads/stats");
    if (!response.ok) {
      return;
    }
    const payload = await readJson<{ data?: UserLeadStats[] }>(response);
    setUserStats(payload?.data ?? []);
  };

  const loadSchools = async () => {
    if (!currentUser) {
      return;
    }
    const response = await fetch("/api/schools");
    if (response.ok) {
      const data = await readJson<{ data?: School[] }>(response);
      setSchools(data?.data ?? []);
    }
  };

  const loadStaffSchools = async () => {
    if (!currentUser) return;
    const response = await fetch(`/api/schools?assignedTo=${currentUser.id}`);
    if (response.ok) {
      const data = await readJson<{ data?: School[] }>(response);
      setStaffSchools(data?.data ?? []);
    }
  };

  const loadCallLists = async () => {
    if (!currentUser) {
      return;
    }
    const response = await fetch("/api/call-lists");
    if (!response.ok) {
      return;
    }
    const payload = await readJson<{ data?: CallList[] }>(response);
    setCallLists(payload?.data ?? []);
  };

  const handleAddToCallList = async (replace: boolean = false) => {
    if (selectedLeadIds.length === 0) return;
    
    let listId = selectedCallListId;
    
    // Create new list if name provided
    if (newCallListName.trim()) {
      const response = await fetch("/api/call-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newCallListName.trim() })
      });
      if (!response.ok) {
        setError("Failed to create call list");
        return;
      }
      const payload = await readJson<{ data?: CallList }>(response);
      listId = payload?.data?.id ?? null;
    }
    
    if (!listId) {
      setError("Please select a call list or enter a new list name");
      return;
    }
    
    // Clear existing items if replacing
    if (replace) {
      const clearResponse = await fetch(`/api/call-lists/${listId}/items`, {
        method: "DELETE"
      });
      if (!clearResponse.ok) {
        setError("Failed to clear existing items");
        return;
      }
    }
    
    // Add leads to list
    const response = await fetch(`/api/call-lists/${listId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadIds: selectedLeadIds })
    });
    
    if (!response.ok) {
      setError("Failed to add leads to call list");
      return;
    }
    
    setShowCallListModal(false);
    setNewCallListName("");
    setSelectedCallListId(null);
    setReplaceCallList(false);
    setSelectedLeadIds([]);
    await loadCallLists();
    alert(`${replace ? "Replaced" : "Added"} ${selectedLeadIds.length} leads in call list`);
  };

  useEffect(() => {
    if (!currentUser) {
      return;
    }
    loadLeads();
    loadUsers();
    loadSchools();
    loadUserStats();
    loadCallLists();
    loadStaffSchools();
  }, [currentUser, page, staffStatusFilter, staffCallFilter, staffInterestFilter, staffSchoolFilter, staffSearch]);

  // Reset page to 1 when staff mobile filters change
  useEffect(() => {
    if (isStaffMobile) {
      setPage(1);
    }
  }, [staffStatusFilter, staffCallFilter, staffInterestFilter, staffSchoolFilter, staffSearch, isStaffMobile]);

  // Reset page to 1 when admin search changes
  useEffect(() => {
    if (!isMobile && adminSearch) {
      setPage(1);
    }
  }, [adminSearch, isMobile]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });

      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to save lead");
      }

      setForm(emptyForm);
      await loadLeads();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const parseCsv = (text: string) => {
    const rows: string[][] = [];
    let current = "";
    let inQuotes = false;
    let row: string[] = [];

    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      const next = text[i + 1];

      if (char === '"' && inQuotes && next === '"') {
        current += '"';
        i += 1;
        continue;
      }

      if (char === '"') {
        inQuotes = !inQuotes;
        continue;
      }

      if (char === "," && !inQuotes) {
        row.push(current);
        current = "";
        continue;
      }

      if ((char === "\n" || char === "\r") && !inQuotes) {
        if (char === "\r" && next === "\n") {
          i += 1;
        }
        row.push(current);
        if (row.some((cell) => cell.trim().length > 0)) {
          rows.push(row);
        }
        row = [];
        current = "";
        continue;
      }

      current += char;
    }

    if (current.length > 0 || row.length > 0) {
      row.push(current);
      if (row.some((cell) => cell.trim().length > 0)) {
        rows.push(row);
      }
    }

    return rows;
  };

  const handleImportFile = async (file: File | null) => {
    if (!file || !currentUser) {
      return;
    }

    setImportError(null);
    setImportResult(null);

    try {
      const text = await file.text();
      const rows = parseCsv(text);
      if (rows.length < 2) {
        throw new Error("CSV needs a header row and at least one data row.");
      }

      const headers = rows[0].map((header) => header.trim().toLowerCase());
      const records = rows.slice(1).map((values) => {
        const record: Record<string, string> = {};
        headers.forEach((header, index) => {
          record[header] = (values[index] ?? "").trim();
        });
        return record;
      });

      const mapped = records.map((record) => {
        const genderValue = record.gender
          ? record.gender.toLowerCase()
          : undefined;
        return {
          schoolName: record.school || record.schoolname || undefined,
          name: record.name ?? "",
          gender: genderValue,
          phone: record.phonenumber || record.phone || undefined,
          parentName: record.fathername || record.parentname || undefined,
          assignedUserId: importAssignUserId ?? null
        };
      });

      const response = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: mapped })
      });
      const payload = await readJson<{
        created?: number;
        errors?: { index: number; error: string }[];
        error?: string;
      }>(response);
      if (!response.ok) {
        throw new Error(payload?.error ?? "Import failed");
      }

      const errorCount = payload?.errors?.length ?? 0;
      setImportResult(
        `Imported ${payload?.created ?? 0} leads.${errorCount ? ` ${errorCount} rows failed.` : ""}`
      );
      await loadLeads();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleApplyFilters = () => {
    setPage(1);
    loadLeads();
  };

  const getDateString = (daysFromNow: number) => {
    const date = new Date();
    date.setDate(date.getDate() + daysFromNow);
    return date.toISOString().slice(0, 10);
  };

  const handleBulkAssign = async () => {
    if (!bulkAssignUserId || selectedLeadIds.length === 0) {
      return;
    }
    const assignedDates: string[] = [];
    if (bulkAssignDateOptions.today) assignedDates.push(getDateString(0));
    if (bulkAssignDateOptions.tomorrow) assignedDates.push(getDateString(1));
    if (bulkAssignDateOptions.dayAfter) assignedDates.push(getDateString(2));
    if (bulkAssignDateOptions.custom1) assignedDates.push(bulkAssignDateOptions.custom1);
    if (bulkAssignDateOptions.custom2) assignedDates.push(bulkAssignDateOptions.custom2);

    const response = await fetch("/api/leads/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadIds: selectedLeadIds,
        assignedUserId: bulkAssignUserId,
        assignedDates
      })
    });
    if (response.ok) {
      setSelectedLeadIds([]);
      setBulkAssignDateOptions({
        today: false,
        tomorrow: false,
        dayAfter: false,
        custom1: "",
        custom2: ""
      });
      await loadLeads();
    }
  };

  const handleCleanup = async (deleteSchools: boolean) => {
    if (!confirm("Delete all leads and interactions?")) {
      return;
    }
    if (
      deleteSchools &&
      !confirm("Also delete all schools? This cannot be undone.")
    ) {
      return;
    }
    const response = await fetch("/api/leads/cleanup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deleteSchools })
    });
    if (response.ok) {
      await loadLeads();
      loadSchools();
    }
  };

  const staffFilteredLeads = leads;
  const staffDesktopFilteredLeads =
    !isMobile && currentUser?.role === "staff"
      ? leads.filter((lead) => {
          if (!adminSearch.trim()) {
            return true;
          }
          const query = adminSearch.trim().toLowerCase();
          const normalizedQuery = query.replace(/\s+/g, "").replace(/^\+91/, "");
          const normalizedPhone = (lead.phone ?? "")
            .replace(/\s+/g, "")
            .replace(/^\+91/, "");
          return (
            lead.name.toLowerCase().includes(query) ||
            (lead.parentName ?? "").toLowerCase().includes(query) ||
            normalizedPhone.includes(normalizedQuery)
          );
        })
      : leads;

  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
  const adminFilteredLeads =
    isAdmin && !isStaffMobile
      ? leads.filter((lead) => {
          if (!adminSearch.trim()) {
            return true;
          }
          const query = adminSearch.trim().toLowerCase();
          const normalizedQuery = query.replace(/\s+/g, "").replace(/^\+91/, "");
          const normalizedPhone = (lead.phone ?? "")
            .replace(/\s+/g, "")
            .replace(/^\+91/, "");
          return (
            lead.name.toLowerCase().includes(query) ||
            (lead.parentName ?? "").toLowerCase().includes(query) ||
            normalizedPhone.includes(normalizedQuery)
          );
        })
      : leads;

  const desktopFilteredLeads =
    isAdmin
      ? adminFilteredLeads
      : staffDesktopFilteredLeads;

  const getAssignedUserName = (userId: number | null) => {
    if (!userId) return "—";
    const user = users.find((u) => u.id === userId);
    return user?.name ?? "—";
  };

  return (
    <div
      className={`grid ${isStaffMobile ? "mobile-staff" : ""}`}
      style={{ gap: 24 }}
    >
      <div className="actions spread">
        <div>
          <h1 className="page-title">Leads</h1>
          <p className="page-subtitle">
            Storage: {storage}
            {storage === "unknown" && " (Check browser console for details)"}
            {databaseInfo && (
              <>
                <br />
                DB Source: {databaseInfo.source} 
                {databaseInfo.present ? ` (✓ ${databaseInfo.length} chars)` : ' (✗ not found)'}
                {databaseInfo.availableVars && databaseInfo.availableVars.length > 0 && (
                  <> | Available: {databaseInfo.availableVars.join(', ')}</>
                )}
              </>
            )}
          </p>
        </div>
        <div className="actions">
          <Link className="chip" href="/leads">
            Dashboard
          </Link>
          <Link className="chip" href="/profile">
            Profile
          </Link>
          {currentUser?.role === "staff" && (
            <Link className="chip" href="/call-lists/my">
              Call List
            </Link>
          )}
          {isAdmin && (
            <>
              <Link className="chip" href="/assignments">
                Assignments
              </Link>
              <Link className="chip" href="/reports">
                Reports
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
            </>
          )}
        </div>
      </div>

      <AuthCard auth={auth} />

      {currentUser && isAdmin && userStats.length > 0 && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>User Lead Stats</h2>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>New</th>
                  <th>In Progress</th>
                  <th>Closed</th>
                  <th>Admitted</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {userStats.map((stat) => (
                  <tr key={stat.name}>
                    <td>{stat.name}</td>
                    <td>{stat.new}</td>
                    <td>{stat.inProgress}</td>
                    <td>{stat.closed}</td>
                    <td>{stat.admitted}</td>
                    <td><strong>{stat.totalLeads}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {currentUser && (
        <>
          {isAdmin && (
            <details className="card" open>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                Add new lead
              </summary>
              <div style={{ marginTop: 16 }}>
              <form className="grid" onSubmit={handleSubmit}>
              <div className="grid grid-2">
                <div>
                  <label>School</label>
                  <select
                    value={form.schoolId ?? ""}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        schoolId: event.target.value
                          ? Number(event.target.value)
                          : null
                      }))
                    }
                  >
                    <option value="">Select school</option>
                    {schools.map((school) => (
                      <option key={school.id} value={school.id}>
                        {school.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Name</label>
                  <input
                    required
                    value={form.name}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        name: event.target.value
                      }))
                    }
                    placeholder="Student name"
                  />
                </div>
                <div>
                  <label>Gender</label>
                  <select
                    value={form.gender ?? ""}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        gender: event.target.value
                          ? (event.target.value as "male" | "female")
                          : undefined
                      }))
                    }
                  >
                    <option value="">Select gender</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
                <div>
                  <label>Phone</label>
                  <input
                    value={form.phone ?? ""}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        phone: event.target.value
                      }))
                    }
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div>
                  <label>Parent Name</label>
                  <input
                    value={form.parentName ?? ""}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        parentName: event.target.value
                      }))
                    }
                    placeholder="Parent name"
                  />
                </div>
                <div>
                  <label>Status</label>
                  <select
                    value={form.status}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        status: event.target.value as LeadStatus
                      }))
                    }
                  >
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>
                        {status.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Follow-up Date</label>
                  <input
                    type="date"
                    value={form.followupDate ?? ""}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        followupDate: event.target.value
                      }))
                    }
                  />
                </div>
                <div>
                  <label>Source of Data</label>
                  <input
                    value={form.sourceOfData ?? ""}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        sourceOfData: event.target.value
                      }))
                    }
                    placeholder="Website form"
                  />
                </div>
                {isAdmin && (
                  <div>
                    <label>Assigned to</label>
                    <select
                      value={form.assignedUserId ?? ""}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          assignedUserId: event.target.value
                            ? Number(event.target.value)
                            : null
                        }))
                      }
                    >
                      <option value="">Unassigned</option>
                      {users.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.name} ({user.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {isAdmin && (
                  <div>
                    <label>Add new school</label>
                    <div className="actions">
                      <input
                        value={newSchoolName}
                        onChange={(event) =>
                          setNewSchoolName(event.target.value)
                        }
                        placeholder="New school name"
                      />
                      <button
                        className="secondary"
                        type="button"
                        onClick={async () => {
                          if (!newSchoolName.trim()) {
                            return;
                          }
                          const response = await fetch("/api/schools", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ name: newSchoolName })
                          });
                          if (response.ok) {
                            setNewSchoolName("");
                            loadSchools();
                          }
                        }}
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label>Comments</label>
                <textarea
                  value={form.comments ?? ""}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      comments: event.target.value
                    }))
                  }
                  placeholder="Add comments..."
                />
              </div>
              <div className="actions">
                <button className="primary" disabled={loading} type="submit">
                  Create lead
                </button>
              </div>
              {error && <p className="muted">{error}</p>}
              </form>
              </div>
            </details>
          )}

          {isAdmin && (
            <details className="card">
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                Filters
              </summary>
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
                    onChange={(event) =>
                      setFilters((prev) => ({
                        ...prev,
                        status: event.target.value
                      }))
                    }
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
                  <label>Follow-up date</label>
                  <input
                    type="date"
                    value={filters.followupDate}
                    onChange={(event) =>
                      setFilters((prev) => ({
                        ...prev,
                        followupDate: event.target.value
                      }))
                    }
                  />
                </div>
              </div>
              <div className="actions">
                <button
                  className="primary"
                  type="button"
                  onClick={handleApplyFilters}
                >
                  Apply filters
                </button>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    setFilters({ schoolId: "", status: "", followupDate: "" });
                    setPage(1);
                    loadLeads();
                  }}
                >
                  Clear
                </button>
              </div>
            </details>
          )}

          {isAdmin && (
            <details className="card">
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                Bulk assign
              </summary>
              <div style={{ marginTop: 16 }}>
                <div style={{ marginBottom: 12 }}>
                  <label>Counselor</label>
                  <select
                    value={bulkAssignUserId ?? ""}
                    onChange={(event) =>
                      setBulkAssignUserId(
                        event.target.value ? Number(event.target.value) : null
                      )
                    }
                  >
                    <option value="">Select counselor</option>
                    {users.map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.name} ({user.role === "staff" ? "counselor" : user.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label>Assigned Dates (select one or more)</label>
                  <div className="actions" style={{ marginTop: 8, flexWrap: "wrap" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="checkbox"
                        checked={bulkAssignDateOptions.today}
                        onChange={(e) =>
                          setBulkAssignDateOptions((prev) => ({ ...prev, today: e.target.checked }))
                        }
                      />
                      Today ({getDateString(0)})
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="checkbox"
                        checked={bulkAssignDateOptions.tomorrow}
                        onChange={(e) =>
                          setBulkAssignDateOptions((prev) => ({ ...prev, tomorrow: e.target.checked }))
                        }
                      />
                      Tomorrow ({getDateString(1)})
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <input
                        type="checkbox"
                        checked={bulkAssignDateOptions.dayAfter}
                        onChange={(e) =>
                          setBulkAssignDateOptions((prev) => ({ ...prev, dayAfter: e.target.checked }))
                        }
                      />
                      Day After ({getDateString(2)})
                    </label>
                  </div>
                  <div className="grid grid-2" style={{ marginTop: 8 }}>
                    <div>
                      <label>Custom Date 1</label>
                      <input
                        type="date"
                        value={bulkAssignDateOptions.custom1}
                        onChange={(e) =>
                          setBulkAssignDateOptions((prev) => ({ ...prev, custom1: e.target.value }))
                        }
                      />
                    </div>
                    <div>
                      <label>Custom Date 2</label>
                      <input
                        type="date"
                        value={bulkAssignDateOptions.custom2}
                        onChange={(e) =>
                          setBulkAssignDateOptions((prev) => ({ ...prev, custom2: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                </div>
                <p className="muted" style={{ marginBottom: 12 }}>
                  If multiple dates are selected, leads will be split equally across those dates.
                </p>
                <div className="actions">
                  <button
                    className="primary"
                    type="button"
                    onClick={handleBulkAssign}
                  >
                    Assign {selectedLeadIds.length} selected
                  </button>
                </div>
              </div>
            </details>
          )}

          {isAdmin && (
            <details className="card">
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                Add to Call List
              </summary>
              <div style={{ marginTop: 16 }}>
                <p className="muted" style={{ marginBottom: 12 }}>
                  Select leads from the table below, then add them to a call list.
                </p>
                <div style={{ marginBottom: 12 }}>
                  <label>Select existing list</label>
                  <select
                    value={selectedCallListId ?? ""}
                    onChange={(e) => {
                      setSelectedCallListId(e.target.value ? Number(e.target.value) : null);
                      if (e.target.value) setNewCallListName("");
                    }}
                  >
                    <option value="">-- Select a list --</option>
                    {callLists.map((list) => (
                      <option key={list.id} value={list.id}>
                        {list.name} ({list.itemCount ?? 0} items)
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label>Or create new list</label>
                  <input
                    placeholder="New list name"
                    value={newCallListName}
                    onChange={(e) => {
                      setNewCallListName(e.target.value);
                      if (e.target.value) setSelectedCallListId(null);
                    }}
                  />
                </div>
                <div className="actions">
                  <button
                    className="primary"
                    type="button"
                    onClick={() => handleAddToCallList(false)}
                    disabled={selectedLeadIds.length === 0}
                  >
                    Add {selectedLeadIds.length} leads
                  </button>
                  <button
                    className="secondary"
                    type="button"
                    onClick={() => handleAddToCallList(true)}
                    disabled={selectedLeadIds.length === 0 || !selectedCallListId}
                  >
                    Replace list
                  </button>
                  <Link href="/call-lists" className="chip light">
                    Manage Call Lists
                  </Link>
                </div>
              </div>
            </details>
          )}

          {isAdmin && (
            <details className="card">
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                Bulk import leads
              </summary>
              <p className="muted" style={{ marginTop: 16 }}>
                Upload a CSV from Excel or Google Sheets. Columns supported:
                <br />
                <strong>school, name, fatherName, phoneNumber</strong>
              </p>
              <div style={{ maxWidth: 320, marginBottom: 12 }}>
                <label>Assign imported leads to</label>
                <select
                  value={importAssignUserId ?? ""}
                  onChange={(event) =>
                    setImportAssignUserId(
                      event.target.value ? Number(event.target.value) : null
                    )
                  }
                >
                  <option value="">Use CSV assignedUserId</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name} ({user.role === "staff" ? "counselor" : user.role})
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(event) =>
                  handleImportFile(event.target.files?.[0] ?? null)
                }
              />
              {importResult && <p className="muted">{importResult}</p>}
              {importError && <p className="muted">{importError}</p>}
            </details>
          )}

          {isAdmin && (
            <details className="card">
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                Data cleanup
              </summary>
              <div className="actions" style={{ marginTop: 16 }}>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => handleCleanup(false)}
                >
                  Delete all leads
                </button>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => handleCleanup(true)}
                >
                  Delete leads + schools
                </button>
              </div>
            </details>
          )}

          {currentUser.role === "staff" && !isMobile && (
            <details className="card" open>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                Filters
              </summary>
              <div className="grid grid-2" style={{ marginTop: 16 }}>
                <div>
                  <label>School</label>
                  <select
                    value={staffFilters.schoolId}
                    onChange={(event) =>
                      setStaffFilters((prev) => ({
                        ...prev,
                        schoolId: event.target.value
                      }))
                    }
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
                    value={staffFilters.status}
                    onChange={(event) =>
                      setStaffFilters((prev) => ({
                        ...prev,
                        status: event.target.value
                      }))
                    }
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
                  <label>Follow-up date</label>
                  <input
                    type="date"
                    value={staffFilters.followupDate}
                    onChange={(event) =>
                      setStaffFilters((prev) => ({
                        ...prev,
                        followupDate: event.target.value
                      }))
                    }
                  />
                </div>
              </div>
              <div className="actions">
                <button
                  className="primary"
                  type="button"
                  onClick={() => {
                    setPage(1);
                    loadLeads();
                  }}
                >
                  Apply filters
                </button>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    setStaffFilters({ schoolId: "", status: "", followupDate: "" });
                    setPage(1);
                    loadLeads();
                  }}
                >
                  Clear
                </button>
              </div>
            </details>
          )}

          <div className="card">
            <div className="actions" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>Lead List</h2>
              <span className="pill">{loading ? "Loading..." : "Ready"}</span>
            </div>

            {isStaffMobile ? (
              <>
                <div className="divider" />
                {callLists.length > 0 && (
                  <div className="actions" style={{ marginTop: 4, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 600, marginRight: 8 }}>Call List:</span>
                    {callLists.map((list) => (
                      <button
                        key={list.id}
                        type="button"
                        className={`chip ${list.isActive ? "active orange" : "light"}`}
                        onClick={async () => {
                          // Set as active and navigate to first pending item
                          await fetch(`/api/call-lists/${list.id}`, {
                            method: "PUT",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ setActive: true })
                          });
                          const response = await fetch(`/api/call-lists/${list.id}`);
                          if (response.ok) {
                            const payload = await readJson<{ data?: CallList & { items?: { leadId: number; status: string }[] } }>(response);
                            const firstPending = payload?.data?.items?.find(item => item.status === "pending");
                            if (firstPending) {
                              window.location.href = `/leads/${firstPending.leadId}`;
                            } else {
                              alert("No pending items in this list");
                            }
                          }
                        }}
                      >
                        📋 {list.name} ({list.completedCount ?? 0}/{list.itemCount ?? 0})
                      </button>
                    ))}
                  </div>
                )}
                <div className="divider" />
                <div className="actions" style={{ marginTop: 4, flexWrap: "wrap", gap: 8 }}>
                  <input
                    placeholder="Search name, parent, phone"
                    value={staffSearch}
                    onChange={(event) => {
                      setStaffSearch(event.target.value);
                      setPage(1);
                    }}
                    style={{ flex: 1, minWidth: 150 }}
                  />
                  <button
                    type="button"
                    className="chip active orange"
                    disabled={staffFilteredLeads.length === 0}
                    onClick={async () => {
                      // Get or create a personal call list for the staff
                      let listId: number | null = null;
                      const existingList = callLists.find(l => l.name === currentUser?.name);
                      if (existingList) {
                        listId = existingList.id;
                      } else {
                        const response = await fetch("/api/call-lists", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ name: currentUser?.name || "My List" })
                        });
                        if (response.ok) {
                          const payload = await readJson<{ data?: CallList }>(response);
                          listId = payload?.data?.id ?? null;
                        }
                      }
                      if (listId) {
                        // Clear and replace with all filtered leads
                        await fetch(`/api/call-lists/${listId}/items`, { method: "DELETE" });
                        const leadIds = staffFilteredLeads.map(l => l.id);
                        const response = await fetch(`/api/call-lists/${listId}/items`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ leadIds })
                        });
                        if (response.ok) {
                          alert(`Added ${leadIds.length} leads to your call list`);
                          await loadCallLists();
                        }
                      }
                    }}
                  >
                    Set as Call List ({total})
                  </button>
                </div>
                <div className="divider" />
                <div className="chip-row">
                  {(["all", ...statusOptions] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      className={`chip ${status === staffStatusFilter ? "active orange" : "light"}`}
                      onClick={() => {
                        setStaffStatusFilter(status);
                        setPage(1);
                      }}
                    >
                      {status === "all" ? "All Leads" : status.toUpperCase()}
                    </button>
                  ))}
                </div>
                <div className="divider" />
                <div className="chip-row">
                  <button
                    type="button"
                    className={`chip ${staffCallFilter === "all" ? "active orange" : "light"}`}
                    onClick={() => {
                      setStaffCallFilter("all");
                      setPage(1);
                    }}
                  >
                    All Calls
                  </button>
                  <button
                    type="button"
                    className={`chip ${staffCallFilter === "connected" ? "active orange" : "light"}`}
                    onClick={() => {
                      setStaffCallFilter("connected");
                      setPage(1);
                    }}
                  >
                    Connected
                  </button>
                  <button
                    type="button"
                    className={`chip ${staffCallFilter === "not_connected" ? "active orange" : "light"}`}
                    onClick={() => {
                      setStaffCallFilter("not_connected");
                      setPage(1);
                    }}
                  >
                    Not Connected
                  </button>
                  <button
                    type="button"
                    className={`chip ${staffCallFilter === "closed" ? "active orange" : "light"}`}
                    onClick={() => {
                      setStaffCallFilter("closed");
                      setPage(1);
                    }}
                  >
                    Closed
                  </button>
                  <button
                    type="button"
                    className={`chip ${staffCallFilter === "with_followup" ? "active orange" : "light"}`}
                    onClick={() => {
                      setStaffCallFilter("with_followup");
                      setPage(1);
                    }}
                  >
                    With Followup
                  </button>
                </div>
                <div className="divider" />
                <div className="chip-row">
                  <button
                    type="button"
                    className={`chip ${staffInterestFilter === "all" ? "active orange" : "light"}`}
                    onClick={() => {
                      setStaffInterestFilter("all");
                      setPage(1);
                    }}
                  >
                    All Interest
                  </button>
                  <button
                    type="button"
                    className={`chip ${staffInterestFilter === "positive" ? "active orange" : "light"}`}
                    onClick={() => {
                      setStaffInterestFilter("positive");
                      setPage(1);
                    }}
                  >
                    Positive
                  </button>
                  <button
                    type="button"
                    className={`chip ${staffInterestFilter === "warm" ? "active orange" : "light"}`}
                    onClick={() => {
                      setStaffInterestFilter("warm");
                      setPage(1);
                    }}
                  >
                    Warm
                  </button>
                </div>
                <div className="divider" />
                <div className="chip-row">
                  <select
                    value={staffSchoolFilter}
                    onChange={(e) => {
                      setStaffSchoolFilter(e.target.value === "all" ? "all" : Number(e.target.value));
                      setPage(1);
                    }}
                    style={{ flex: 1, minWidth: 150 }}
                  >
                    <option value="all">All schools</option>
                    {staffSchools.map((school) => (
                      <option key={school.id} value={school.id}>
                        {school.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="divider" />
                <div className="grid" style={{ gap: 12 }}>
                  {staffFilteredLeads.length === 0 && (
                    <div className="muted">No leads yet.</div>
                  )}
                  {staffFilteredLeads.map((lead) => (
                    <div className="mobile-lead-card card soft" key={lead.id}>
                      <div className="mobile-lead-row">
                        <div>
                          <div className="mobile-lead-name">{lead.name}</div>
                          <div className="mobile-lead-sub">
                            {lead.parentName ?? "—"}
                          </div>
                        </div>
                        {lead.phone ? (
                          <a href={`tel:${lead.phone}`}>
                            <span className="mobile-call-button">📞</span>
                          </a>
                        ) : (
                          <span className="mobile-call-button">—</span>
                        )}
                      </div>
                      <div className="mobile-lead-row">
                        <span className={`status-pill ${getStatusClass(lead.status)}`}>
                          {lead.status}
                        </span>
                        {lead.followupDate ? (
                          <span className="mobile-lead-sub" style={{ color: "var(--primary)", fontWeight: 600 }}>
                            📅 {lead.followupDate}
                          </span>
                        ) : (
                          <span className="mobile-lead-sub">
                            {lead.assignedDate ?? "No date"}
                          </span>
                        )}
                      </div>
                      <div className="mobile-lead-row">
                        <Link className="chip" href={`/leads/${lead.id}`}>
                          Open
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="actions" style={{ marginTop: 12 }}>
                  <input
                    placeholder="Filter by name, parent, phone"
                    value={adminSearch}
                    onChange={(event) => setAdminSearch(event.target.value)}
                  />
                </div>
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        {isAdmin && (
                          <th>
                            <input
                              type="checkbox"
                              checked={
                                desktopFilteredLeads.length > 0 &&
                                desktopFilteredLeads.every((lead) =>
                                  selectedLeadIds.includes(lead.id)
                                )
                              }
                              onChange={(event) => {
                                if (event.target.checked) {
                                  setSelectedLeadIds((prev) => {
                                    const next = new Set(prev);
                                    desktopFilteredLeads.forEach((lead) =>
                                      next.add(lead.id)
                                    );
                                    return Array.from(next);
                                  });
                                } else {
                                  setSelectedLeadIds((prev) =>
                                    prev.filter(
                                      (id) =>
                                        !desktopFilteredLeads.some(
                                          (lead) => lead.id === id
                                        )
                                    )
                                  );
                                }
                              }}
                            />
                          </th>
                        )}
                        <th>Candidate</th>
                        <th>Parent</th>
                        <th>School</th>
                        <th>Status</th>
                        <th>Assigned To</th>
                        <th>Assigned Date</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                    {desktopFilteredLeads.length === 0 && (
                      <tr>
                        <td
                          colSpan={isAdmin ? 8 : 7}
                          className="muted"
                        >
                          No leads found.
                        </td>
                      </tr>
                    )}
                      {desktopFilteredLeads.map((lead) => (
                        <tr key={lead.id}>
                          {isAdmin && (
                            <td>
                              <input
                                type="checkbox"
                                checked={selectedLeadIds.includes(lead.id)}
                                onChange={(event) => {
                                  setSelectedLeadIds((prev) =>
                                    event.target.checked
                                      ? [...prev, lead.id]
                                      : prev.filter((id) => id !== lead.id)
                                  );
                                }}
                              />
                            </td>
                          )}
                          <td>
                            <strong>{lead.name}</strong>
                          </td>
                          <td>{lead.parentName ?? "—"}</td>
                          <td>{lead.schoolName ?? "—"}</td>
                          <td>
                            <span className={`status-pill ${getStatusClass(lead.status)}`}>
                              {lead.status}
                            </span>
                          </td>
                          <td>
                            {getAssignedUserName(lead.assignedUserId)}
                          </td>
                          <td>
                            {lead.assignedDate ?? "—"}
                          </td>
                          <td>
                            <Link className="ghost" href={`/leads/${lead.id}`}>
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mobile-list">
                  {leads.length === 0 && (
                    <div className="muted">No leads yet. Add one above.</div>
                  )}
                  {leads.map((lead) => (
                    <div className="mobile-card" key={lead.id}>
                      <div className="mobile-card-title">{lead.name}</div>
                      <div className="muted">{lead.parentName ?? "—"}</div>
                      <div className="mobile-card-row">
                        <span>{getAssignedUserName(lead.assignedUserId)}</span>
                        <span>{lead.assignedDate ?? "—"}</span>
                        <span className={`status-pill ${getStatusClass(lead.status)}`}>
                          {lead.status}
                        </span>
                      </div>
                      <div className="actions" style={{ marginTop: 8 }}>
                        <Link className="chip" href={`/leads/${lead.id}`}>
                          View
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="actions" style={{ marginTop: 12 }}>
              <button
                className="secondary"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Prev
              </button>
              <span className="muted">
                Page {page} of {Math.max(1, Math.ceil(total / pageSize))}
              </span>
              <button
                className="secondary"
                type="button"
                disabled={page >= Math.ceil(total / pageSize)}
                onClick={() =>
                  setPage((prev) =>
                    Math.min(prev + 1, Math.ceil(total / pageSize))
                  )
                }
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
