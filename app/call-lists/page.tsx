"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";
import type { CallList, CallListItem, User } from "@/lib/types";

export default function CallListsPage() {
  const auth = useAuth();
  const { currentUser } = auth;
  const [callLists, setCallLists] = useState<CallList[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newListName, setNewListName] = useState("");
  const [selectedList, setSelectedList] = useState<(CallList & { items?: CallListItem[] }) | null>(null);
  const [nameFilter, setNameFilter] = useState("");
  const [phoneFilter, setPhoneFilter] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [newListUserId, setNewListUserId] = useState<number | null>(null);
  const activeBranchId = currentUser?.currentBranch?.id ?? null;
  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";

  const loadCallLists = async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/call-lists");
      if (!response.ok) throw new Error("Failed to load call lists");
      const payload = await readJson<{ data?: CallList[] }>(response);
      setCallLists(payload?.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    if (!isAdmin) return;
    const response = await fetch("/api/users");
    if (response.ok) {
      const payload = await readJson<{ data?: User[] }>(response);
      setUsers(payload?.data ?? []);
    }
  };

  const loadCallListDetails = async (id: number) => {
    try {
      const response = await fetch(`/api/call-lists/${id}`);
      if (!response.ok) throw new Error("Failed to load call list");
      const payload = await readJson<{ data?: CallList & { items?: CallListItem[] } }>(response);
      setSelectedList(payload?.data ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleCreateList = async () => {
    if (!newListName.trim()) return;
    if (isAdmin && !newListUserId) {
      setError("Select a staff owner for the new call list");
      return;
    }
    try {
      const response = await fetch("/api/call-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newListName.trim(),
          ...(isAdmin && newListUserId ? { userId: newListUserId } : {})
        })
      });
      if (!response.ok) throw new Error("Failed to create call list");
      setNewListName("");
      setNewListUserId(null);
      await loadCallLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleSetActive = async (id: number) => {
    try {
      const response = await fetch(`/api/call-lists/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setActive: true })
      });
      if (!response.ok) throw new Error("Failed to set active");
      await loadCallLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleDeleteList = async (id: number) => {
    if (!confirm("Delete this call list?")) return;
    try {
      const response = await fetch(`/api/call-lists/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Failed to delete");
      setSelectedList(null);
      await loadCallLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleClearItems = async (id: number) => {
    if (!confirm("Clear all items from this list?")) return;
    try {
      const response = await fetch(`/api/call-lists/${id}/items`, { method: "DELETE" });
      if (!response.ok) throw new Error("Failed to clear items");
      await loadCallLists();
      if (selectedList?.id === id) {
        await loadCallListDetails(id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleStartCalling = async (list: CallList) => {
    await handleSetActive(list.id);
    // Get first pending item
    const response = await fetch(`/api/call-lists/${list.id}`);
    if (response.ok) {
      const payload = await readJson<{ data?: CallList & { items?: CallListItem[] } }>(response);
      const firstPending = payload?.data?.items?.find(item => item.status === "pending");
      if (firstPending) {
        window.location.href = `/leads/${firstPending.leadId}`;
      }
    }
  };

  useEffect(() => {
    if (currentUser) {
      loadCallLists();
      loadUsers();
    }
  }, [currentUser, activeBranchId]);

  useEffect(() => {
    if (!currentUser) return;

    const refreshOnFocus = () => {
      loadCallLists();
      loadUsers();
    };

    window.addEventListener("focus", refreshOnFocus);
    return () => window.removeEventListener("focus", refreshOnFocus);
  }, [currentUser, activeBranchId]);

  if (!currentUser) {
    return <AuthCard auth={auth} />;
  }

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div className="actions spread">
        <div>
          <h1 className="page-title">Call Lists</h1>
          <p className="page-subtitle">Manage your call lists</p>
        </div>
        <div className="actions">
          <Link className="chip" href="/leads">Back to Leads</Link>
        </div>
      </div>

      {error && <div className="card"><p className="muted">{error}</p></div>}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Create New List</h2>
        <div className="actions">
          <input
            placeholder="List name"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreateList()}
          />
          {isAdmin && (
            <select
              value={newListUserId ?? ""}
              onChange={(e) => setNewListUserId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">Select staff owner</option>
              {users.filter((user) => user.role === "staff").map((user) => (
                <option key={user.id} value={user.id}>{user.name}</option>
              ))}
            </select>
          )}
          <button className="primary" onClick={handleCreateList}>
            Create
          </button>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Your Call Lists</h2>
        {loading && <p className="muted">Loading...</p>}
        {!loading && callLists.length === 0 && (
          <p className="muted">No call lists yet. Create one above or add leads from the Leads page.</p>
        )}
        {callLists.length > 0 && (
          <>
            <div className="desktop-only">
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Progress</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {callLists.map((list) => (
                      <tr key={list.id}>
                        <td>
                          <button
                            className="chip light"
                            onClick={() => loadCallListDetails(list.id)}
                          >
                            {list.name}
                          </button>
                        </td>
                        <td>
                          {list.completedCount ?? 0} / {list.itemCount ?? 0}
                        </td>
                        <td>
                          {list.isActive ? (
                            <span className="status-pill in-progress">Active</span>
                          ) : (
                            <span className="status-pill new">Inactive</span>
                          )}
                        </td>
                        <td>
                          <div className="actions">
                            {(list.itemCount ?? 0) > 0 && (
                              <button
                                className="chip active orange"
                                onClick={() => handleStartCalling(list)}
                              >
                                Start Calling
                              </button>
                            )}
                            {!list.isActive && (
                              <button
                                className="chip light"
                                onClick={() => handleSetActive(list.id)}
                              >
                                Set Active
                              </button>
                            )}
                            <button
                              className="chip light"
                              onClick={() => handleClearItems(list.id)}
                            >
                              Clear
                            </button>
                            <button
                              className="chip light"
                              onClick={() => handleDeleteList(list.id)}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="call-lists-mobile-list">
              {callLists.map((list) => (
                <div className="call-list-mobile-card" key={list.id}>
                  <div className="mobile-card-row">
                    <button
                      className="call-list-mobile-title"
                      onClick={() => loadCallListDetails(list.id)}
                    >
                      {list.name}
                    </button>
                    <span className={`status-pill ${list.isActive ? "in-progress" : "new"}`}>
                      {list.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <div className="call-list-mobile-progress">
                    {list.completedCount ?? 0} / {list.itemCount ?? 0} completed
                  </div>
                  <div className="actions call-list-mobile-actions">
                    <button className="chip light" onClick={() => loadCallListDetails(list.id)}>
                      View
                    </button>
                    {(list.itemCount ?? 0) > 0 && (
                      <button className="chip active orange" onClick={() => handleStartCalling(list)}>
                        Call
                      </button>
                    )}
                    {!list.isActive && (
                      <button className="chip light" onClick={() => handleSetActive(list.id)}>
                        Set Active
                      </button>
                    )}
                    <button className="chip light" onClick={() => handleClearItems(list.id)}>
                      Clear
                    </button>
                    <button className="chip light" onClick={() => handleDeleteList(list.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {selectedList && (
        <div className="card">
          <div className="actions spread">
            <h2 style={{ margin: 0 }}>{selectedList.name} - Items</h2>
            <button className="chip light" onClick={() => setSelectedList(null)}>
              Close
            </button>
          </div>
          
          {/* Filters */}
          <div className="actions" style={{ marginTop: 16, marginBottom: 16 }}>
            <input
              placeholder="Filter by name..."
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              style={{ width: 200 }}
            />
            <input
              placeholder="Filter by phone..."
              value={phoneFilter}
              onChange={(e) => setPhoneFilter(e.target.value)}
              style={{ width: 200 }}
            />
            {(nameFilter || phoneFilter) && (
              <button
                className="chip light"
                onClick={() => { setNameFilter(""); setPhoneFilter(""); }}
              >
                Clear
              </button>
            )}
          </div>
          
          {selectedList.items && selectedList.items.length > 0 ? (
            <>
              <div className="desktop-only">
                <div className="table-wrapper" style={{ marginTop: 16 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Lead</th>
                        <th>Phone</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedList.items
                        .filter((item) => {
                          const matchesName = nameFilter
                            ? (item.leadName ?? "").toLowerCase().includes(nameFilter.toLowerCase())
                            : true;
                          const matchesPhone = phoneFilter
                            ? (item.leadPhone ?? "").replace(/\s/g, "").includes(phoneFilter.replace(/\s/g, ""))
                            : true;
                          return matchesName && matchesPhone;
                        })
                        .map((item) => (
                          <tr key={item.id}>
                            <td>{item.sequence}</td>
                            <td>
                              <Link href={`/leads/${item.leadId}`} className="chip light">
                                {item.leadName ?? `Lead #${item.leadId}`}
                              </Link>
                            </td>
                            <td>{item.leadPhone ?? "—"}</td>
                            <td>
                              {item.status === "done" ? (
                                <span className="status-pill closed">Done</span>
                              ) : (
                                <span className="status-pill new">Pending</span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="mobile-list">
                {selectedList.items
                  .filter((item) => {
                    const matchesName = nameFilter
                      ? (item.leadName ?? "").toLowerCase().includes(nameFilter.toLowerCase())
                      : true;
                    const matchesPhone = phoneFilter
                      ? (item.leadPhone ?? "").replace(/\s/g, "").includes(phoneFilter.replace(/\s/g, ""))
                      : true;
                    return matchesName && matchesPhone;
                  })
                  .map((item) => (
                    <div className="mobile-card" key={item.id}>
                      <div className="mobile-card-title">{item.leadName ?? `Lead #${item.leadId}`}</div>
                      <div className="muted">{item.leadPhone ?? "—"}</div>
                      <div className="mobile-card-row">
                        <span>{item.sequence}</span>
                        <span className={`status-pill ${item.status === "done" ? "closed" : "new"}`}>
                          {item.status === "done" ? "Done" : "Pending"}
                        </span>
                      </div>
                      <div className="actions" style={{ marginTop: 8 }}>
                        <Link className="chip" href={`/leads/${item.leadId}`}>
                          View
                        </Link>
                      </div>
                    </div>
                  ))}
              </div>
            </>
          ) : (
            <p className="muted" style={{ marginTop: 16 }}>
              No items in this list. Add leads from the Leads page.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
