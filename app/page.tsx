"use client";

import { useEffect, useMemo, useState } from "react";

type LeadStatus = "new" | "qualified" | "contacted" | "closed" | "lost";

type Lead = {
  id: number;
  name: string;
  email?: string | null;
  company?: string | null;
  phone?: string | null;
  status: LeadStatus;
  source?: string | null;
  notes?: string | null;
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
};

const emptyForm: LeadInput = {
  name: "",
  email: "",
  company: "",
  phone: "",
  status: "new",
  source: "",
  notes: ""
};

const statusOptions: LeadStatus[] = [
  "new",
  "qualified",
  "contacted",
  "closed",
  "lost"
];

export default function HomePage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [form, setForm] = useState<LeadInput>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [storage, setStorage] = useState<string>("unknown");
  const [error, setError] = useState<string | null>(null);

  const totalLeads = useMemo(() => leads.length, [leads]);

  const loadLeads = async () => {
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

  useEffect(() => {
    loadLeads();
  }, []);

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
      notes: lead.notes ?? ""
    });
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
  };

  return (
    <div className="grid" style={{ gap: 24 }}>
      <div>
        <h1>Lead CRM</h1>
        <p className="muted">
          Simple CRUD app running on {storage}. Total leads: {totalLeads}.
        </p>
      </div>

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
            {editingId && (
              <button className="secondary" type="button" onClick={handleCancel}>
                Cancel
              </button>
            )}
          </div>
          {error && <p className="muted">{error}</p>}
        </form>
      </div>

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
                    <button
                      className="ghost"
                      type="button"
                      onClick={() => handleDelete(lead.id)}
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
  );
}
