"use client";

import { useEffect, useMemo, useState } from "react";

type LeadStatus = "new" | "qualified" | "contacted" | "closed" | "lost";
type UserRole = "admin" | "staff";

type Lead = {
  id: number;
  name: string;
  email?: string | null;
  company?: string | null;
  phone?: string | null;
  status: LeadStatus;
  source?: string | null;
  notes?: string | null;
  assignedUserId?: number | null;
  createdAt: string;
  updatedAt: string;
};

type LeadInput = {
  name: string;
  email?: string;
  company?: string;
  phone?: string;
  status?: LeadStatus;
  source?: string;
  notes?: string;
  assignedUserId?: number | null;
};

type InteractionType = "call" | "email" | "meeting" | "note" | "sms";

type Interaction = {
  id: number;
  leadId: number;
  type: InteractionType;
  notes: string;
  createdAt: string;
};

type InteractionInput = {
  type: InteractionType;
  notes: string;
};

type User = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
};

type UserInput = {
  name: string;
  email: string;
  role: UserRole;
  password?: string;
};

const emptyForm: LeadInput = {
  name: "",
  email: "",
  company: "",
  phone: "",
  status: "new",
  source: "",
  notes: "",
  assignedUserId: null
};

const statusOptions: LeadStatus[] = [
  "new",
  "qualified",
  "contacted",
  "closed",
  "lost"
];

const interactionTypes: InteractionType[] = [
  "call",
  "email",
  "meeting",
  "note",
  "sms"
];

export default function HomePage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [form, setForm] = useState<LeadInput>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [storage, setStorage] = useState<string>("unknown");
  const [error, setError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [loginError, setLoginError] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [userForm, setUserForm] = useState<UserInput>({
    name: "",
    email: "",
    role: "staff",
    password: ""
  });
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [userError, setUserError] = useState<string | null>(null);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [interactionForm, setInteractionForm] = useState<InteractionInput>({
    type: "call",
    notes: ""
  });
  const [interactionError, setInteractionError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [importAssignUserId, setImportAssignUserId] = useState<number | null>(
    null
  );

  const totalLeads = useMemo(() => leads.length, [leads]);
  const userMap = useMemo(() => {
    const map = new Map<number, User>();
    users.forEach((user) => map.set(user.id, user));
    return map;
  }, [users]);

  const loadLeads = async () => {
    if (!currentUser) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/leads");
      if (!response.ok) {
        throw new Error("Failed to load leads");
      }
      const payload = await response.json();
      setLeads(payload.data ?? []);
      setStorage(payload.storage ?? "unknown");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    if (!currentUser || currentUser.role !== "admin") {
      return;
    }
    try {
      const response = await fetch("/api/users");
      if (!response.ok) {
        throw new Error("Failed to load users");
      }
      const payload = await response.json();
      setUsers(payload.data ?? []);
    } catch (err) {
      setUserError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const loadCurrentUser = async () => {
    setAuthLoading(true);
    try {
      const response = await fetch("/api/auth/me");
      if (!response.ok) {
        setCurrentUser(null);
        return;
      }
      const payload = await response.json();
      setCurrentUser(payload.data ?? null);
    } finally {
      setAuthLoading(false);
    }
  };

  const loadInteractions = async (leadId: number) => {
    try {
      const response = await fetch(`/api/leads/${leadId}/interactions`);
      if (!response.ok) {
        throw new Error("Failed to load interactions");
      }
      const payload = await response.json();
      setInteractions(payload.data ?? []);
    } catch (err) {
      setInteractionError(
        err instanceof Error ? err.message : "Unknown error"
      );
    }
  };

  useEffect(() => {
    loadCurrentUser();
  }, []);

  useEffect(() => {
    if (!currentUser) {
      return;
    }
    loadLeads();
    loadUsers();
  }, [currentUser]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const endpoint = editingId ? `/api/leads/${editingId}` : "/api/leads";
      const method = editingId ? "PUT" : "POST";
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });

      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload?.error ?? "Failed to save lead");
      }

      setForm(emptyForm);
      setEditingId(null);
      await loadLeads();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (lead: Lead) => {
    setEditingId(lead.id);
    setForm({
      name: lead.name,
      email: lead.email ?? "",
      company: lead.company ?? "",
      phone: lead.phone ?? "",
      status: lead.status,
      source: lead.source ?? "",
      notes: lead.notes ?? "",
      assignedUserId: lead.assignedUserId ?? null
    });
    setInteractionError(null);
    loadInteractions(lead.id);
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this lead?")) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/leads/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload?.error ?? "Failed to delete lead");
      }
      await loadLeads();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setEditingId(null);
    setForm(emptyForm);
    setInteractions([]);
    setInteractionForm({ type: "call", notes: "" });
    setInteractionError(null);
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm)
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error ?? "Login failed");
      }
      setCurrentUser(payload.data ?? null);
      setLoginForm({ email: "", password: "" });
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
    setLeads([]);
    setUsers([]);
    setEditingId(null);
  };

  const handleUserSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setUserError(null);
    try {
      const endpoint = editingUserId
        ? `/api/users/${editingUserId}`
        : "/api/users";
      const method = editingUserId ? "PUT" : "POST";
      const payload = {
        name: userForm.name,
        email: userForm.email,
        role: userForm.role,
        password: userForm.password || undefined
      };
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const responsePayload = await response.json();
      if (!response.ok) {
        throw new Error(responsePayload?.error ?? "Failed to save user");
      }
      setUserForm({ name: "", email: "", role: "staff", password: "" });
      setEditingUserId(null);
      await loadUsers();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleUserEdit = (user: User) => {
    setEditingUserId(user.id);
    setUserForm({
      name: user.name,
      email: user.email,
      role: user.role,
      password: ""
    });
  };

  const handleUserDelete = async (id: number) => {
    if (!confirm("Delete this user?")) {
      return;
    }
    const response = await fetch(`/api/users/${id}`, { method: "DELETE" });
    if (!response.ok) {
      const payload = await response.json();
      setUserError(payload?.error ?? "Failed to delete user");
      return;
    }
    await loadUsers();
  };

  const handleUserCancel = () => {
    setEditingUserId(null);
    setUserForm({ name: "", email: "", role: "staff", password: "" });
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

      const mapped = records.map((record) => ({
        name: record.name ?? "",
        email: record.email || undefined,
        company: record.company || undefined,
        phone: record.phone || undefined,
        status: (record.status || undefined) as LeadStatus | undefined,
        source: record.source || undefined,
        notes: record.notes || undefined,
        assignedUserId: record.assigneduserid
          ? Number(record.assigneduserid)
          : importAssignUserId ?? null
      }));

      const response = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: mapped })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error ?? "Import failed");
      }

      const errorCount = payload.errors?.length ?? 0;
      setImportResult(
        `Imported ${payload.created} leads.${errorCount ? ` ${errorCount} rows failed.` : ""}`
      );
      await loadLeads();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const handleAddInteraction = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingId) {
      return;
    }
    setInteractionError(null);
    try {
      const response = await fetch(`/api/leads/${editingId}/interactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(interactionForm)
      });

      if (!response.ok) {
        const payload = await response.json();
        throw new Error(payload?.error ?? "Failed to add interaction");
      }

      setInteractionForm({ type: interactionForm.type, notes: "" });
      await loadInteractions(editingId);
    } catch (err) {
      setInteractionError(
        err instanceof Error ? err.message : "Unknown error"
      );
    }
  };

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div>
        <h1>LeadPilot</h1>
        <p className="muted">
          Lead workflow dashboard (storage: {storage}). Total leads:{" "}
          {totalLeads}.
        </p>
      </div>

      {authLoading ? (
        <div className="card">Loading session...</div>
      ) : !currentUser ? (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Sign in</h2>
          <form className="grid" onSubmit={handleLogin}>
            <div className="grid grid-2">
              <div>
                <label>Email</label>
                <input
                  type="email"
                  value={loginForm.email}
                  onChange={(event) =>
                    setLoginForm((prev) => ({
                      ...prev,
                      email: event.target.value
                    }))
                  }
                  required
                />
              </div>
              <div>
                <label>Password</label>
                <input
                  type="password"
                  value={loginForm.password}
                  onChange={(event) =>
                    setLoginForm((prev) => ({
                      ...prev,
                      password: event.target.value
                    }))
                  }
                  required
                />
              </div>
            </div>
            <div className="actions">
              <button className="primary" type="submit">
                Sign in
              </button>
            </div>
            {loginError && <p className="muted">{loginError}</p>}
          </form>
        </div>
      ) : (
        <div className="card">
          <div className="actions" style={{ justifyContent: "space-between" }}>
            <div>
              <strong>{currentUser.name}</strong>
              <div className="muted">
                {currentUser.email} • {currentUser.role.toUpperCase()}
              </div>
            </div>
            <button className="secondary" type="button" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
      )}

      {!currentUser && (
        <div className="card muted">
          Create the first user with the API at{" "}
          <code>/api/users</code> to bootstrap an admin.
        </div>
      )}

      <div className="card">
        <div className="grid grid-2">
          <div>
            <h2 style={{ marginTop: 0 }}>Today's Focus</h2>
            <div className="stat-card">
              <div className="stat-circle">{Math.min(totalLeads, 40)}/40</div>
              <div>
                <strong>{totalLeads} Leads</strong>
                <div className="muted">Tracked in pipeline</div>
              </div>
            </div>
          </div>
          <div>
            <h2 style={{ marginTop: 0 }}>Filter by Status</h2>
            <div className="chip-row">
              {statusOptions.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`chip active ${
                    status === "new"
                      ? "orange"
                      : status === "qualified"
                        ? "purple"
                        : status === "contacted"
                          ? "blue"
                          : "gray"
                  }`}
                >
                  {status.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {currentUser && (
        <div className="card">
        <h2 style={{ marginTop: 0 }}>
          {editingId ? "Edit lead" : "Add new lead"}
        </h2>
        <form className="grid" onSubmit={handleSubmit}>
          <div className="grid grid-2">
            <div>
              <label>Name</label>
              <input
                required
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
                placeholder="Jane Doe"
              />
            </div>
            <div>
              <label>Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, email: event.target.value }))
                }
                placeholder="jane@company.com"
              />
            </div>
            <div>
              <label>Company</label>
              <input
                value={form.company}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, company: event.target.value }))
                }
                placeholder="Acme Inc."
              />
            </div>
            <div>
              <label>Phone</label>
              <input
                value={form.phone}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, phone: event.target.value }))
                }
                placeholder="+1 555 0100"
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
              <label>Source</label>
              <input
                value={form.source}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, source: event.target.value }))
                }
                placeholder="Website form"
              />
            </div>
            {currentUser.role === "admin" && (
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
          </div>
          <div>
            <label>Notes</label>
            <textarea
              value={form.notes}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, notes: event.target.value }))
              }
              placeholder="Add notes about the lead..."
            />
          </div>
          <div className="actions">
            <button className="primary" disabled={loading} type="submit">
              {editingId ? "Save changes" : "Create lead"}
            </button>
            {editingId && form.phone && (
              <a href={`tel:${form.phone}`}>
                <button className="blue" type="button">
                  Tap to call
                </button>
              </a>
            )}
            {editingId && (
              <button className="secondary" type="button" onClick={handleCancel}>
                Cancel
              </button>
            )}
          </div>
          {error && <p className="muted">{error}</p>}
        </form>
      </div>
      )}

      {editingId && currentUser && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Feedback & Notes</h2>
          <form className="grid" onSubmit={handleAddInteraction}>
            <div className="chip-row">
              {interactionTypes.map((type) => (
                <button
                  key={type}
                  type="button"
                  className={`chip active ${
                    type === "call"
                      ? "orange"
                      : type === "email"
                        ? "blue"
                        : type === "meeting"
                          ? "purple"
                          : "gray"
                  }`}
                  onClick={() =>
                    setInteractionForm((prev) => ({ ...prev, type }))
                  }
                >
                  {type.toUpperCase()}
                </button>
              ))}
            </div>
            <div>
              <label>Interaction notes</label>
              <textarea
                value={interactionForm.notes}
                onChange={(event) =>
                  setInteractionForm((prev) => ({
                    ...prev,
                    notes: event.target.value
                  }))
                }
                placeholder="Add call notes, next steps, or feedback..."
              />
            </div>
            <div className="actions">
              <button className="primary" type="submit">
                Save Interaction
              </button>
              <button
                className="secondary"
                type="button"
                onClick={() =>
                  setInteractionForm((prev) => ({ ...prev, notes: "" }))
                }
              >
                Clear
              </button>
            </div>
            {interactionError && <p className="muted">{interactionError}</p>}
          </form>

          <div className="interaction-list">
            {interactions.length === 0 && (
              <div className="muted">No interactions yet.</div>
            )}
            {interactions.map((interaction) => (
              <div className="interaction-item" key={interaction.id}>
                <div className="interaction-meta">
                  {interaction.type.toUpperCase()} •{" "}
                  {new Date(interaction.createdAt).toLocaleString()}
                </div>
                <div>{interaction.notes}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div className="actions" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>Leads</h2>
          <span className="pill">{loading ? "Loading..." : "Ready"}</span>
        </div>

        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Company</th>
              <th>Status</th>
              <th>Contact</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {leads.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  No leads yet. Add one above.
                </td>
              </tr>
            )}
            {leads.map((lead) => (
              <tr key={lead.id}>
                <td>
                  <strong>{lead.name}</strong>
                  <div className="muted">{lead.source}</div>
                </td>
                <td>{lead.company}</td>
                <td>{lead.status}</td>
                <td>
                  <div>{lead.email}</div>
                  <div className="muted">{lead.phone}</div>
                </td>
                <td>
                  <div className="actions">
                    <button
                      className="ghost"
                      type="button"
                      onClick={() => handleEdit(lead)}
                    >
                      Edit
                    </button>
                    {currentUser?.role === "admin" && (
                      <button
                        className="ghost"
                        type="button"
                        onClick={() => handleDelete(lead.id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                  {lead.assignedUserId && (
                    <div className="muted">
                      Assigned to {userMap.get(lead.assignedUserId)?.name ?? "—"}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {currentUser?.role === "admin" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Users</h2>
          <form className="grid" onSubmit={handleUserSubmit}>
            <div className="grid grid-2">
              <div>
                <label>Name</label>
                <input
                  value={userForm.name}
                  onChange={(event) =>
                    setUserForm((prev) => ({
                      ...prev,
                      name: event.target.value
                    }))
                  }
                  required
                />
              </div>
              <div>
                <label>Email</label>
                <input
                  type="email"
                  value={userForm.email}
                  onChange={(event) =>
                    setUserForm((prev) => ({
                      ...prev,
                      email: event.target.value
                    }))
                  }
                  required
                />
              </div>
              <div>
                <label>Role</label>
                <select
                  value={userForm.role}
                  onChange={(event) =>
                    setUserForm((prev) => ({
                      ...prev,
                      role: event.target.value as UserRole
                    }))
                  }
                >
                  <option value="staff">Staff</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label>Password</label>
                <input
                  type="password"
                  value={userForm.password ?? ""}
                  onChange={(event) =>
                    setUserForm((prev) => ({
                      ...prev,
                      password: event.target.value
                    }))
                  }
                  placeholder={editingUserId ? "Leave blank to keep" : ""}
                />
              </div>
            </div>
            <div className="actions">
              <button className="primary" type="submit">
                {editingUserId ? "Save user" : "Create user"}
              </button>
              {editingUserId && (
                <button className="secondary" type="button" onClick={handleUserCancel}>
                  Cancel
                </button>
              )}
            </div>
            {userError && <p className="muted">{userError}</p>}
          </form>

          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.email}</td>
                  <td>{user.role}</td>
                  <td>
                    <div className="actions">
                      <button
                        className="ghost"
                        type="button"
                        onClick={() => handleUserEdit(user)}
                      >
                        Edit
                      </button>
                      <button
                        className="ghost"
                        type="button"
                        onClick={() => handleUserDelete(user.id)}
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
      )}

      {currentUser && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Bulk import leads</h2>
          <p className="muted">
            Upload a CSV from Excel or Google Sheets. Columns supported:
            <br />
            <strong>
              name, email, company, phone, status, source, notes,
              assignedUserId
            </strong>
          </p>
          {currentUser.role === "admin" && (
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
                    {user.name} ({user.role})
                  </option>
                ))}
              </select>
            </div>
          )}
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => handleImportFile(event.target.files?.[0] ?? null)}
          />
          {importResult && <p className="muted">{importResult}</p>}
          {importError && <p className="muted">{importError}</p>}
        </div>
      )}
    </div>
  );
}
