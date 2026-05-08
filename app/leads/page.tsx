"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";
import { useIsMobile } from "@/app/components/use-mobile";
import type { CallList, Lead, LeadStatus, School, User } from "@/lib/types";

const statusOptions: LeadStatus[] = ["new", "in progress", "closed", "admitted"];

const getStatusClass = (status: LeadStatus) => status.replace(" ", "-");

export default function LeadsPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [filters, setFilters] = useState({ schoolId: "", status: "", followupDate: "", assignedUserId: "", interestFilter: "" });
  const [staffFilters, setStaffFilters] = useState({ schoolId: "", status: "", followupDate: "" });
  const [selectedLeadIds, setSelectedLeadIds] = useState<number[]>([]);
  const [showAssignPanel, setShowAssignPanel] = useState(false);
  const [bulkAssignUserId, setBulkAssignUserId] = useState<number | null>(null);
  const [bulkAssignUserIds, setBulkAssignUserIds] = useState<number[]>([]);
  const [bulkAssignMode, setBulkAssignMode] = useState<"single" | "group">("single");
  const [bulkAssignDateOptions, setBulkAssignDateOptions] = useState({
    today: false, tomorrow: false, dayAfter: false, custom: ""
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const isMobile = useIsMobile();
  const isStaffMobile = isMobile && currentUser?.role === "staff";
  const [staffStatusFilter, setStaffStatusFilter] = useState<LeadStatus | "all">("all");
  const [staffCallFilter, setStaffCallFilter] = useState<"all" | "connected" | "not_connected" | "closed" | "with_followup">("all");
  const [staffInterestFilter, setStaffInterestFilter] = useState<"all" | "positive" | "warm">("all");
  const [staffSearch, setStaffSearch] = useState("");
  const [staffSchoolFilter, setStaffSchoolFilter] = useState<number | "all">("all");
  const [adminSearch, setAdminSearch] = useState("");
  const [callLists, setCallLists] = useState<CallList[]>([]);
  const [selectedCallListId, setSelectedCallListId] = useState<number | null>(null);
  const [newCallListName, setNewCallListName] = useState("");
  const [callListUserId, setCallListUserId] = useState<number | null>(null);
  const [staffSchools, setStaffSchools] = useState<School[]>([]);
  const [listSort, setListSort] = useState<"followup" | "priority">("followup");

  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
  const activeBranchId = currentUser?.currentBranch?.id ?? null;

  const loadLeads = async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (isAdmin) {
        if (filters.schoolId) params.set("schoolId", filters.schoolId);
        if (filters.status) params.set("status", filters.status);
        if (filters.followupDate) params.set("followupDate", filters.followupDate);
        if (filters.assignedUserId) params.set("assignedUserId", filters.assignedUserId);
        if (filters.interestFilter) params.set("interestFilter", filters.interestFilter);
        if (adminSearch.trim()) params.set("search", adminSearch.trim());
      } else if (currentUser.role === "staff" && !isMobile) {
        if (staffFilters.schoolId) params.set("schoolId", staffFilters.schoolId);
        if (staffFilters.status) params.set("status", staffFilters.status);
        if (staffFilters.followupDate) params.set("followupDate", staffFilters.followupDate);
      } else if (currentUser.role === "staff" && isMobile) {
        if (staffStatusFilter !== "all") params.set("status", staffStatusFilter);
        if (staffCallFilter !== "all") params.set("callFilter", staffCallFilter);
        if (staffInterestFilter !== "all") params.set("interestFilter", staffInterestFilter);
        if (staffSchoolFilter !== "all") params.set("schoolId", String(staffSchoolFilter));
        if (staffSearch.trim()) params.set("search", staffSearch.trim());
      }
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));
      if (listSort === "priority") params.set("sort", "priority");

      const response = await fetch(`/api/leads?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to load leads");
      const payload = await readJson<{ data?: Lead[]; total?: number; error?: string }>(response);
      if (payload?.error) throw new Error(payload.error);
      setLeads(payload?.data ?? []);
      setTotal(payload?.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    if (!currentUser || !isAdmin) return;
    const response = await fetch("/api/users");
    if (response.ok) {
      const payload = await readJson<{ data?: User[] }>(response);
      setUsers(payload?.data ?? []);
    }
  };

  const loadSchools = async () => {
    if (!currentUser) return;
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
    if (!currentUser) return;
    const response = await fetch("/api/call-lists");
    if (response.ok) {
      const payload = await readJson<{ data?: CallList[] }>(response);
      setCallLists(payload?.data ?? []);
    }
  };

  useEffect(() => {
    if (!currentUser) return;
    loadLeads();
    loadUsers();
    loadSchools();
    loadCallLists();
    loadStaffSchools();
  }, [currentUser, activeBranchId, page, listSort, staffStatusFilter, staffCallFilter, staffInterestFilter, staffSchoolFilter, staffSearch]);

  // Reset to page 1 and clear filters when branch changes
  useEffect(() => {
    setPage(1);
    setFilters({ schoolId: "", status: "", followupDate: "", assignedUserId: "", interestFilter: "" });
    setAdminSearch("");
    setSelectedLeadIds([]);
  }, [activeBranchId]);

  useEffect(() => {
    if (isStaffMobile) setPage(1);
  }, [staffStatusFilter, staffCallFilter, staffInterestFilter, staffSchoolFilter, staffSearch, isStaffMobile]);

  useEffect(() => {
    if (!isAdmin) {
      setCallListUserId(null);
      return;
    }

    const selectedAssignedIds = selectedLeadIds
      .map((id) => leads.find((lead) => lead.id === id)?.assignedUserId ?? null)
      .filter((id): id is number => id != null);
    const uniqueAssignedIds = Array.from(new Set(selectedAssignedIds));
    const filteredUserId =
      filters.assignedUserId && filters.assignedUserId !== "unassigned"
        ? Number(filters.assignedUserId)
        : null;

    if (filteredUserId && users.some((user) => user.id === filteredUserId && user.role === "staff")) {
      setCallListUserId(filteredUserId);
    } else if (uniqueAssignedIds.length === 1 && users.some((user) => user.id === uniqueAssignedIds[0] && user.role === "staff")) {
      setCallListUserId(uniqueAssignedIds[0]);
    }
  }, [filters.assignedUserId, isAdmin, leads, selectedLeadIds, users]);

  const getDateString = (daysFromNow: number) => {
    const date = new Date();
    date.setDate(date.getDate() + daysFromNow);
    return date.toISOString().slice(0, 10);
  };

  const handleBulkAssign = async () => {
    const assignedDates: string[] = [];
    if (bulkAssignDateOptions.today) assignedDates.push(getDateString(0));
    if (bulkAssignDateOptions.tomorrow) assignedDates.push(getDateString(1));
    if (bulkAssignDateOptions.dayAfter) assignedDates.push(getDateString(2));
    if (bulkAssignDateOptions.custom) assignedDates.push(bulkAssignDateOptions.custom);

    if (bulkAssignMode === "single") {
      if (!bulkAssignUserId || selectedLeadIds.length === 0) return;
      const response = await fetch("/api/leads/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadIds: selectedLeadIds, assignedUserId: bulkAssignUserId, assignedDates })
      });
      if (!response.ok) return;
    } else {
      // Group assignment — distribute leads round-robin across selected staff
      if (bulkAssignUserIds.length === 0 || selectedLeadIds.length === 0) return;
      const chunks: { userId: number; leadIds: number[] }[] = bulkAssignUserIds.map((id) => ({ userId: id, leadIds: [] }));
      selectedLeadIds.forEach((lid, i) => chunks[i % chunks.length].leadIds.push(lid));
      await Promise.all(
        chunks
          .filter((c) => c.leadIds.length > 0)
          .map((c) =>
            fetch("/api/leads/assign", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ leadIds: c.leadIds, assignedUserId: c.userId, assignedDates })
            })
          )
      );
    }

    setSelectedLeadIds([]);
    setShowAssignPanel(false);
    setBulkAssignDateOptions({ today: false, tomorrow: false, dayAfter: false, custom: "" });
    await loadLeads();
  };

  const handleAddToCallList = async (replace: boolean = false) => {
    if (selectedLeadIds.length === 0) return;
    let listId = selectedCallListId;

    if (newCallListName.trim()) {
      if (isAdmin && !callListUserId) {
        setError("Select a staff owner for the new call list");
        return;
      }

      const response = await fetch("/api/call-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCallListName.trim(),
          ...(isAdmin && callListUserId ? { userId: callListUserId } : {})
        })
      });
      if (!response.ok) { setError("Failed to create call list"); return; }
      const payload = await readJson<{ data?: CallList }>(response);
      listId = payload?.data?.id ?? null;
    }

    if (!listId) { setError("Select a call list or enter a new list name"); return; }

    if (replace) {
      await fetch(`/api/call-lists/${listId}/items`, { method: "DELETE" });
    }

    const response = await fetch(`/api/call-lists/${listId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadIds: selectedLeadIds })
    });
    if (!response.ok) { setError("Failed to add leads to call list"); return; }

    setNewCallListName("");
    setCallListUserId(null);
    setSelectedCallListId(null);
    setSelectedLeadIds([]);
    await loadCallLists();
    alert(`${replace ? "Replaced" : "Added"} ${selectedLeadIds.length} leads in call list`);
  };

  const staffFilteredLeads = leads;
  const adminFilteredLeads = isAdmin && !isStaffMobile ? leads : leads;
  const desktopFilteredLeads = adminFilteredLeads;

  const getAssignedUserName = (userId: number | null) => {
    if (!userId) return "—";
    return users.find((u) => u.id === userId)?.name ?? "—";
  };

  return (
    <div className={`grid ${isStaffMobile ? "mobile-staff" : ""}`} style={{ gap: 24 }}>
      {/* Page header */}
      <div className="actions spread">
        <div>
          <h1 className="page-title">Leads</h1>
          <p className="page-subtitle">
            {isAdmin ? `${total} leads` : "Your assigned leads"}
          </p>
        </div>
        {isAdmin && (
          <div className="actions">
            <Link className="chip" href="/leads/new">+ Add Lead</Link>
            <Link className="chip light" href="/leads/import">↑ Import CSV</Link>
          </div>
        )}
      </div>

      {!currentUser && <AuthCard auth={auth} />}

      {currentUser && (
        <>
          {/* Admin filters — always visible inline */}
          {isAdmin && (
            <div className="card">
              <div className="grid grid-2" style={{ gap: 12 }}>
                <div>
                  <label>Search</label>
                  <input
                    placeholder="Name, parent name, phone..."
                    value={adminSearch}
                    onChange={(e) => setAdminSearch(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (setPage(1), loadLeads())}
                  />
                </div>
                <div>
                  <label>School</label>
                  <select
                    value={filters.schoolId}
                    onChange={(e) => setFilters((prev) => ({ ...prev, schoolId: e.target.value }))}
                  >
                    <option value="">All schools</option>
                    {schools.map((school) => (
                      <option key={school.id} value={String(school.id)}>{school.name}</option>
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
                    {statusOptions.map((s) => (
                      <option key={s} value={s}>{s.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Follow-up date</label>
                  <input
                    type="date"
                    value={filters.followupDate}
                    onChange={(e) => setFilters((prev) => ({ ...prev, followupDate: e.target.value }))}
                  />
                </div>
                <div>
                  <label>Assigned to</label>
                  <select
                    value={filters.assignedUserId}
                    onChange={(e) => setFilters((prev) => ({ ...prev, assignedUserId: e.target.value }))}
                  >
                    <option value="">All counselors</option>
                    <option value="unassigned">— Unassigned —</option>
                    {users.filter((u) => u.role === "staff").map((u) => (
                      <option key={u.id} value={String(u.id)}>{u.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Interest level</label>
                  <select
                    value={filters.interestFilter}
                    onChange={(e) => setFilters((prev) => ({ ...prev, interestFilter: e.target.value }))}
                  >
                    <option value="">All leads</option>
                    <option value="warm">Warm</option>
                    <option value="positive">Positive</option>
                  </select>
                </div>
                <div>
                  <label>Sort</label>
                  <select
                    value={listSort}
                    onChange={(e) => setListSort(e.target.value as "followup" | "priority")}
                  >
                    <option value="followup">Follow-up date</option>
                    <option value="priority">Call priority (score)</option>
                  </select>
                </div>
              </div>
              <div className="actions" style={{ marginTop: 12 }}>
                <button className="primary" type="button" onClick={() => { setPage(1); loadLeads(); }}>
                  Apply
                </button>
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    setFilters({ schoolId: "", status: "", followupDate: "", assignedUserId: "", interestFilter: "" });
                    setAdminSearch("");
                    setPage(1);
                    loadLeads();
                  }}
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Selection action bar — only when leads are selected */}
          {selectedLeadIds.length > 0 && (
            <div className="card" style={{ borderLeft: "4px solid #1f2f44" }}>
              {/* Compact bar — always visible when leads are checked */}
              <div className="actions" style={{ justifyContent: "space-between" }}>
                <strong style={{ color: "#1f2f44" }}>{selectedLeadIds.length} lead{selectedLeadIds.length !== 1 ? "s" : ""} selected</strong>
                <div className="actions">
                  <button
                    type="button"
                    className={`chip ${showAssignPanel ? "chip-active" : ""}`}
                    onClick={() => setShowAssignPanel((p) => !p)}
                  >
                    {showAssignPanel ? "▲ Hide actions" : isAdmin ? "▼ Assign / Add to list" : "▼ Add to call list"}
                  </button>
                  <button className="secondary" type="button" onClick={() => { setSelectedLeadIds([]); setShowAssignPanel(false); }}>
                    Clear
                  </button>
                </div>
              </div>

              {/* Expandable panel */}
              {showAssignPanel && (
              <div style={{ marginTop: 16 }}>
              <div className={`grid ${isAdmin ? "grid-2" : ""}`} style={{ gap: 20 }}>
                {/* Assign panel — admin only */}
                {isAdmin && <div>
                  <div className="actions" style={{ marginBottom: 8 }}>
                    <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>Assign to counselor</p>
                    <div className="actions" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className={`chip ${bulkAssignMode === "single" ? "chip-active" : "light"}`}
                        style={{ fontSize: 11 }}
                        onClick={() => setBulkAssignMode("single")}
                      >Single</button>
                      <button
                        type="button"
                        className={`chip ${bulkAssignMode === "group" ? "chip-active" : "light"}`}
                        style={{ fontSize: 11 }}
                        onClick={() => setBulkAssignMode("group")}
                      >Group (round-robin)</button>
                    </div>
                  </div>

                  {bulkAssignMode === "single" ? (
                    <select
                      value={bulkAssignUserId ?? ""}
                      onChange={(e) => setBulkAssignUserId(e.target.value ? Number(e.target.value) : null)}
                    >
                      <option value="">Select counselor</option>
                      {users.filter((u) => u.role === "staff").map((u) => (
                        <option key={u.id} value={u.id}>{u.name}</option>
                      ))}
                    </select>
                  ) : (
                    <div style={{ display: "grid", gap: 6, padding: "8px 10px", border: "1px solid #e5e7eb", borderRadius: 6, background: "#f9fafb" }}>
                      {users.filter((u) => u.role === "staff").length === 0 && (
                        <span className="muted" style={{ fontSize: 12 }}>No staff in this branch</span>
                      )}
                      {users.filter((u) => u.role === "staff").map((u) => {
                        const checked = bulkAssignUserIds.includes(u.id);
                        const share = bulkAssignUserIds.length > 0 && checked
                          ? Math.ceil(selectedLeadIds.length / bulkAssignUserIds.length)
                          : null;
                        return (
                          <label key={u.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => setBulkAssignUserIds((prev) =>
                                e.target.checked ? [...prev, u.id] : prev.filter((id) => id !== u.id)
                              )}
                            />
                            <span style={{ flex: 1 }}>{u.name}</span>
                            {share !== null && (
                              <span className="muted" style={{ fontSize: 11 }}>~{share} leads</span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <div style={{ display: "flex", gap: 12, marginTop: 10, flexWrap: "wrap" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13 }}>
                      <input type="checkbox" checked={bulkAssignDateOptions.today}
                        onChange={(e) => setBulkAssignDateOptions((p) => ({ ...p, today: e.target.checked }))} />
                      Today
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13 }}>
                      <input type="checkbox" checked={bulkAssignDateOptions.tomorrow}
                        onChange={(e) => setBulkAssignDateOptions((p) => ({ ...p, tomorrow: e.target.checked }))} />
                      Tomorrow
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13 }}>
                      <input type="checkbox" checked={bulkAssignDateOptions.dayAfter}
                        onChange={(e) => setBulkAssignDateOptions((p) => ({ ...p, dayAfter: e.target.checked }))} />
                      Day After
                    </label>
                  </div>
                  <div style={{ marginTop: 8, maxWidth: 200 }}>
                    <input type="date" value={bulkAssignDateOptions.custom}
                      onChange={(e) => setBulkAssignDateOptions((p) => ({ ...p, custom: e.target.value }))}
                      placeholder="Custom date" />
                  </div>
                  <button
                    className="primary"
                    type="button"
                    style={{ marginTop: 10 }}
                    onClick={handleBulkAssign}
                    disabled={
                      bulkAssignMode === "single"
                        ? !bulkAssignUserId
                        : bulkAssignUserIds.length === 0
                    }
                  >
                    Assign {selectedLeadIds.length} leads
                  </button>
                </div>}

                {/* Call list panel — available for all users */}
                <div>
                  <p style={{ margin: "0 0 8px", fontWeight: 600, fontSize: 14 }}>Add to call list</p>
                  <select
                    value={selectedCallListId ?? ""}
                    onChange={(e) => {
                      setSelectedCallListId(e.target.value ? Number(e.target.value) : null);
                      if (e.target.value) setNewCallListName("");
                    }}
                  >
                    <option value="">-- Select existing list --</option>
                    {callLists.map((list) => (
                      <option key={list.id} value={list.id}>
                        {list.name}{list.userName ? ` - ${list.userName}` : ""} ({list.itemCount ?? 0} items)
                      </option>
                    ))}
                  </select>
                  <div style={{ marginTop: 8 }}>
                    <input
                      placeholder="Or create new list..."
                      value={newCallListName}
                      onChange={(e) => { setNewCallListName(e.target.value); if (e.target.value) setSelectedCallListId(null); }}
                    />
                  </div>
                  {isAdmin && newCallListName.trim() && (
                    <div style={{ marginTop: 8 }}>
                      <select
                        value={callListUserId ?? ""}
                        onChange={(e) => setCallListUserId(e.target.value ? Number(e.target.value) : null)}
                      >
                        <option value="">Select staff owner</option>
                        {users.filter((u) => u.role === "staff").map((u) => (
                          <option key={u.id} value={u.id}>{u.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="actions" style={{ marginTop: 10 }}>
                    <button
                      className="primary"
                      type="button"
                      onClick={() => handleAddToCallList(false)}
                      disabled={Boolean(isAdmin && newCallListName.trim() && !callListUserId)}
                    >
                      Add to list
                    </button>
                    {selectedCallListId && (
                      <button className="secondary" type="button" onClick={() => handleAddToCallList(true)}>
                        Replace list
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {error && <p className="muted" style={{ marginTop: 8 }}>{error}</p>}
              </div>
              )}
            </div>
          )}

          {/* Staff desktop filters */}
          {currentUser.role === "staff" && !isMobile && (
            <div className="card">
              <div className="grid grid-2" style={{ gap: 12 }}>
                <div>
                  <label>School</label>
                  <select
                    value={staffFilters.schoolId}
                    onChange={(e) => setStaffFilters((p) => ({ ...p, schoolId: e.target.value }))}
                  >
                    <option value="">All schools</option>
                    {schools.map((s) => (
                      <option key={s.id} value={String(s.id)}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Status</label>
                  <select
                    value={staffFilters.status}
                    onChange={(e) => setStaffFilters((p) => ({ ...p, status: e.target.value }))}
                  >
                    <option value="">All statuses</option>
                    {statusOptions.map((s) => (
                      <option key={s} value={s}>{s.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Follow-up date</label>
                  <input
                    type="date"
                    value={staffFilters.followupDate}
                    onChange={(e) => setStaffFilters((p) => ({ ...p, followupDate: e.target.value }))}
                  />
                </div>
                <div>
                  <label>Sort</label>
                  <select
                    value={listSort}
                    onChange={(e) => setListSort(e.target.value as "followup" | "priority")}
                  >
                    <option value="followup">Follow-up date</option>
                    <option value="priority">Call priority (score)</option>
                  </select>
                </div>
              </div>
              <div className="actions" style={{ marginTop: 12 }}>
                <button className="primary" type="button" onClick={() => { setPage(1); loadLeads(); }}>Apply</button>
                <button className="secondary" type="button" onClick={() => { setStaffFilters({ schoolId: "", status: "", followupDate: "" }); setPage(1); loadLeads(); }}>Clear</button>
              </div>
            </div>
          )}

          {/* Lead table / mobile cards */}
          <div className="card">
            <div className="actions" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>
                {loading ? "Loading..." : `${total} leads`}
              </h2>
              {selectedLeadIds.length === 0 && (
                <span className="muted" style={{ fontSize: 13 }}>Check rows to {isAdmin ? "assign or " : ""}add to call list</span>
              )}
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
                    onChange={(e) => { setStaffSearch(e.target.value); setPage(1); }}
                    style={{ flex: 1, minWidth: 150 }}
                  />
                  <button
                    type="button"
                    className="chip active orange"
                    disabled={staffFilteredLeads.length === 0}
                    onClick={async () => {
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
                      onClick={() => { setStaffStatusFilter(status); setPage(1); }}
                    >
                      {status === "all" ? "All Leads" : status.toUpperCase()}
                    </button>
                  ))}
                </div>
                <div className="divider" />
                <div className="chip-row">
                  {(["all", "connected", "not_connected", "closed", "with_followup"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`chip ${staffCallFilter === f ? "active orange" : "light"}`}
                      onClick={() => { setStaffCallFilter(f); setPage(1); }}
                    >
                      {f === "all" ? "All Calls" : f === "not_connected" ? "Not Connected" : f === "with_followup" ? "With Followup" : f.charAt(0).toUpperCase() + f.slice(1)}
                    </button>
                  ))}
                </div>
                <div className="divider" />
                <div className="chip-row">
                  {(["all", "positive", "warm"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`chip ${staffInterestFilter === f ? "active orange" : "light"}`}
                      onClick={() => { setStaffInterestFilter(f); setPage(1); }}
                    >
                      {f === "all" ? "All Interest" : f.charAt(0).toUpperCase() + f.slice(1)}
                    </button>
                  ))}
                </div>
                <div className="divider" />
                <div style={{ padding: "0 4px" }}>
                  <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>Sort</label>
                  <select
                    value={listSort}
                    onChange={(e) => { setListSort(e.target.value as "followup" | "priority"); setPage(1); }}
                    style={{ width: "100%", maxWidth: 280 }}
                  >
                    <option value="followup">Follow-up date</option>
                    <option value="priority">Call priority (score)</option>
                  </select>
                </div>
                <div className="divider" />
                <div className="chip-row">
                  <select
                    value={staffSchoolFilter}
                    onChange={(e) => { setStaffSchoolFilter(e.target.value === "all" ? "all" : Number(e.target.value)); setPage(1); }}
                    style={{ flex: 1, minWidth: 150 }}
                  >
                    <option value="all">All schools</option>
                    {staffSchools.map((school) => (
                      <option key={school.id} value={school.id}>{school.name}</option>
                    ))}
                  </select>
                </div>
                <div className="divider" />
                <div className="grid" style={{ gap: 12 }}>
                  {staffFilteredLeads.length === 0 && <div className="muted">No leads yet.</div>}
                  {staffFilteredLeads.map((lead) => (
                    <div className="mobile-lead-card card soft" key={lead.id}>
                      <div className="mobile-lead-row">
                        <div>
                          <div className="mobile-lead-name">{lead.name}</div>
                          <div className="mobile-lead-sub">{lead.parentName ?? "—"}</div>
                        </div>
                        {lead.phone ? (
                          <a href={`tel:${lead.phone}`}><span className="mobile-call-button">📞</span></a>
                        ) : (
                          <span className="mobile-call-button">—</span>
                        )}
                      </div>
                      <div className="mobile-lead-row">
                        <span className={`status-pill ${getStatusClass(lead.status)}`}>{lead.status}</span>
                        {listSort === "priority" && lead.priorityScore != null ? (
                          <span className="mobile-lead-sub" style={{ fontWeight: 600 }}>
                            ★ Score {lead.priorityScore.toFixed(1)}
                          </span>
                        ) : lead.followupDate ? (
                          <span className="mobile-lead-sub" style={{ color: "var(--primary)", fontWeight: 600 }}>
                            📅 {lead.followupDate}
                          </span>
                        ) : (
                          <span className="mobile-lead-sub">{lead.assignedDate ?? "No date"}</span>
                        )}
                      </div>
                      <div className="mobile-lead-row">
                        <Link className="chip" href={`/leads/${lead.id}`}>Open</Link>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="table-wrapper" style={{ marginTop: 12 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>
                          <input
                            type="checkbox"
                            checked={desktopFilteredLeads.length > 0 && desktopFilteredLeads.every((l) => selectedLeadIds.includes(l.id))}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedLeadIds((prev) => Array.from(new Set([...prev, ...desktopFilteredLeads.map((l) => l.id)])));
                              } else {
                                setSelectedLeadIds((prev) => prev.filter((id) => !desktopFilteredLeads.some((l) => l.id === id)));
                              }
                            }}
                          />
                        </th>
                        <th>Candidate</th>
                        <th>Parent</th>
                        <th>School</th>
                        <th>Status</th>
                        <th>Assigned To</th>
                        <th>Assigned Date</th>
                        {listSort === "priority" && <th title="Higher = contact sooner">Priority</th>}
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {desktopFilteredLeads.length === 0 && (
                        <tr>
                          <td
                            colSpan={listSort === "priority" ? 9 : 8}
                            className="muted"
                          >
                            No leads found.
                          </td>
                        </tr>
                      )}
                      {desktopFilteredLeads.map((lead) => (
                        <tr key={lead.id}>
                          <td>
                            <input
                              type="checkbox"
                              checked={selectedLeadIds.includes(lead.id)}
                              onChange={(e) => setSelectedLeadIds((prev) => e.target.checked ? [...prev, lead.id] : prev.filter((id) => id !== lead.id))}
                            />
                          </td>
                          <td><strong>{lead.name}</strong></td>
                          <td>{lead.parentName ?? "—"}</td>
                          <td>{lead.schoolName ?? "—"}</td>
                          <td>
                            <span className={`status-pill ${getStatusClass(lead.status)}`}>{lead.status}</span>
                          </td>
                          <td>{getAssignedUserName(lead.assignedUserId)}</td>
                          <td>{lead.assignedDate ?? "—"}</td>
                          {listSort === "priority" && (
                            <td className="tabular-nums">{lead.priorityScore != null ? lead.priorityScore.toFixed(1) : "—"}</td>
                          )}
                          <td>
                            <Link className="ghost" href={`/leads/${lead.id}`}>View</Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mobile-list">
                  {leads.length === 0 && <div className="muted">No leads yet.</div>}
                  {leads.map((lead) => (
                    <div className="mobile-card" key={lead.id}>
                      <div className="mobile-card-title">{lead.name}</div>
                      <div className="muted">{lead.parentName ?? "—"}</div>
                      <div className="mobile-card-row">
                        <span>{getAssignedUserName(lead.assignedUserId)}</span>
                        <span>{lead.assignedDate ?? "—"}</span>
                        <span className={`status-pill ${getStatusClass(lead.status)}`}>{lead.status}</span>
                      </div>
                      <div className="actions" style={{ marginTop: 8 }}>
                        <Link className="chip" href={`/leads/${lead.id}`}>View</Link>
                        {lead.phone && (
                          <a href={`tel:${lead.phone}`}>
                            <span className="chip light">📞 Call</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="actions" style={{ marginTop: 12 }}>
              <button className="secondary" type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Prev
              </button>
              <span className="muted">Page {page} of {Math.max(1, Math.ceil(total / pageSize))}</span>
              <button className="secondary" type="button" disabled={page >= Math.ceil(total / pageSize)} onClick={() => setPage((p) => Math.min(p + 1, Math.ceil(total / pageSize)))}>
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
