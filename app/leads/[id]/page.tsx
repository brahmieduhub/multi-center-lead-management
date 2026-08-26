
"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthCard } from "@/app/components/auth-card";
import { readJson } from "@/app/components/http";
import { useAuth } from "@/app/components/auth-context";
import { useIsMobile } from "@/app/components/use-mobile";
import type {
  Interaction,
  InteractionType,
  Lead,
  LeadInput,
  LeadStatus,
  School,
  User,
  CallListItem
} from "@/lib/types";

const statusOptions: LeadStatus[] = ["new", "in progress", "closed", "admitted"];

const getStatusClass = (status: LeadStatus) => status.replace(" ", "-");

const interactionTypes: InteractionType[] = ["call", "walkin"];

type NextBestActionResult = {
  next_action: string;
  reason: string;
  followup_days: number;
  priority: "high" | "medium" | "low";
};

export default function LeadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const leadIdParam = Array.isArray(params.id) ? params.id[0] : params.id;
  const leadId = leadIdParam ? Number.parseInt(leadIdParam, 10) : null;
  const searchParams = useSearchParams();
  const fromCallList = searchParams.get("fromCallList") === "true";
  const callListId = searchParams.get("callListId");

  const auth = useAuth();
  const { currentUser } = auth;
  const [lead, setLead] = useState<Lead | null>(null);
  const [form, setForm] = useState<LeadInput | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [newSchoolName, setNewSchoolName] = useState("");
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [interactionForm, setInteractionForm] = useState({
    type: "call" as InteractionType,
    notes: ""
  });
  const [interactionError, setInteractionError] = useState<string | null>(null);
  const isAdmin = currentUser?.role === "super_admin" || currentUser?.role === "branch_admin";
  const isMobile = useIsMobile();
  const isStaffMobile = isMobile && currentUser?.role === "staff";
  const [callLevel, setCallLevel] = useState<
    "connected" | "not_connected" | "wrong_number" | ""
  >("");
  const [connectedOption, setConnectedOption] = useState<
    "interested" | "callback" | "not_interested" | ""
  >("");
  const [interestedStream, setInterestedStream] = useState("");
  const [interestLevel, setInterestLevel] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [interestedFollowup, setInterestedFollowup] = useState("");
  const [interestedRemarks, setInterestedRemarks] = useState("");
  const [notConnectedFollowup, setNotConnectedFollowup] = useState("");
  const [notInterestedReason, setNotInterestedReason] = useState("");
  const [notInterestedRemarks, setNotInterestedRemarks] = useState("");
  const [callFreeNotes, setCallFreeNotes] = useState("");
  const [nbaLoading, setNbaLoading] = useState(false);
  const [nbaError, setNbaError] = useState<string | null>(null);
  const [nbaResult, setNbaResult] = useState<NextBestActionResult | null>(null);
  const [callListItem, setCallListItem] = useState<CallListItem | null>(null);

  const buildCallNotes = () => {
    if (!callLevel) {
      return "";
    }
    const lines: string[] = [];
    const titleMap: Record<
      Exclude<typeof callLevel, "">,
      string
    > = {
      connected: "Connected",
      not_connected: "Not connected",
      wrong_number: "Wrong number"
    };
    lines.push(`Call level: ${titleMap[callLevel as Exclude<typeof callLevel, "">]}`);

    if (callLevel === "not_connected") {
      if (notConnectedFollowup) {
        lines.push(`Follow-up date: ${notConnectedFollowup}`);
      }
    }

    if (callLevel === "wrong_number") {
      lines.push("Next action: No further action");
    }

    if (callLevel === "connected") {
      const connectedMap: Record<typeof connectedOption, string> = {
        interested: "Interested",
        callback: "Call back again",
        not_interested: "Not interested",
        "": ""
      };
      if (connectedOption) {
        lines.push(`Connected option: ${connectedMap[connectedOption]}`);
      }

      if (connectedOption === "interested") {
        if (interestedStream) lines.push(`Stream: ${interestedStream}`);
        if (interestLevel) lines.push(`Level of interest: ${interestLevel}`);
        if (nextAction) lines.push(`Next action: ${nextAction}`);
        if (interestedFollowup)
          lines.push(`Follow-up date: ${interestedFollowup}`);
        if (interestedRemarks) lines.push(`Remarks: ${interestedRemarks}`);
      }

      if (connectedOption === "callback") {
        if (interestedFollowup)
          lines.push(`Follow-up date: ${interestedFollowup}`);
      }

      if (connectedOption === "not_interested") {
        if (notInterestedReason) lines.push(`Reason: ${notInterestedReason}`);
        if (notInterestedRemarks)
          lines.push(`Remarks: ${notInterestedRemarks}`);
      }
    }

    if (callFreeNotes) {
      lines.push(`Notes: ${callFreeNotes}`);
    }

    return lines.join("\n");
  };

  const loadUsers = async () => {
    if (!currentUser || !isAdmin) {
      return;
    }
    const response = await fetch("/api/users");
    if (!response.ok) {
      return;
    }
    const payload = await response.json();
    setUsers(payload.data ?? []);
  };

  const loadSchools = async () => {
    if (!currentUser) {
      return;
    }
    const response = await fetch("/api/schools");
    if (!response.ok) {
      return;
    }
    const payload = await response.json();
    setSchools(payload.data ?? []);
  };

  const loadLead = async () => {
    if (!currentUser || leadId === null) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/leads/${leadId}`);
      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to load lead");
      }
      const payload = await readJson<{ data?: Lead }>(response);
      setLead(payload?.data ?? null);
      setForm({
        schoolId: payload?.data?.schoolId ?? null,
        schoolName: payload?.data?.schoolName ?? "",
        name: payload?.data?.name ?? "",
        gender: payload?.data?.gender ?? undefined,
        phone: payload?.data?.phone ?? "",
        parentName: payload?.data?.parentName ?? "",
        status: payload?.data?.status ?? "new",
        followupDate: payload?.data?.followupDate ?? "",
        sourceOfData: payload?.data?.sourceOfData ?? "",
        comments: payload?.data?.comments ?? "",
        assignedUserId: payload?.data?.assignedUserId ?? null
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const loadInteractions = async () => {
    if (!currentUser || leadId === null) {
      return;
    }
    try {
      const response = await fetch(`/api/leads/${leadId}/interactions`);
      if (!response.ok) {
        throw new Error("Failed to load interactions");
      }
      const payload = await readJson<{ data?: Interaction[] }>(response);
      setInteractions(payload?.data ?? []);
    } catch (err) {
      setInteractionError(
        err instanceof Error ? err.message : "Unknown error"
      );
    }
  };

  useEffect(() => {
    if (!currentUser || leadId === null) {
      return;
    }
    loadLead();
    loadUsers();
    loadSchools();
    loadInteractions();

    if (callListId) {
      const loadCallListItem = async () => {
        const response = await fetch(`/api/call-lists/${callListId}/items/${leadId}`);
        if (response.ok) {
          const payload = await readJson<{ data?: CallListItem }>(response);
          setCallListItem(payload?.data ?? null);
        }
      };
      loadCallListItem();
    }
  }, [currentUser, leadId, callListId]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) {
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/leads/${leadId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });

      if (!response.ok) {
        const payload = await readJson<{ error?: string }>(response);
        throw new Error(payload?.error ?? "Failed to save lead");
      }

      await loadLead();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Delete this lead?")) {
      return;
    }
    const response = await fetch(`/api/leads/${leadId}`, { method: "DELETE" });
    if (!response.ok) {
      const payload = await readJson<{ error?: string }>(response);
      setError(payload?.error ?? "Failed to delete lead");
      return;
    }
    router.push("/leads");
  };

  const handleAddInteraction = async (event: React.FormEvent) => {
    event.preventDefault();
    setInteractionError(null);
    try {
      if (form) {
        const staffFollowupDate = !isAdmin
          ? (interestedFollowup || undefined)
          : form.followupDate ?? undefined;
        const updateResponse = await fetch(`/api/leads/${leadId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            status: form.status,
            followupDate: staffFollowupDate,
            comments: form.comments ?? undefined
          })
        });
        if (!updateResponse.ok) {
          const payload = await readJson<{ error?: string }>(updateResponse);
          throw new Error(payload?.error ?? "Failed to save lead");
        }
      }

      const composedNotes =
        interactionForm.type === "call" ? buildCallNotes() : interactionForm.notes;
      const notesToSend = composedNotes || interactionForm.notes;
      const followupForInteraction =
        callLevel === "not_connected"
          ? notConnectedFollowup
          : connectedOption === "interested" || connectedOption === "callback"
            ? interestedFollowup
            : "";
      if (notesToSend.trim().length > 0) {
        const response = await fetch(`/api/leads/${leadId}/interactions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: interactionForm.type,
            notes: notesToSend,
            callLevel: callLevel || undefined,
            connectedOption: connectedOption || undefined,
            stream: interestedStream || undefined,
            interestLevel: interestLevel || undefined,
            nextAction: nextAction || undefined,
            followupDate: followupForInteraction || undefined,
            remarks:
              connectedOption === "interested"
                ? interestedRemarks || undefined
                : connectedOption === "not_interested"
                  ? notInterestedRemarks || undefined
                  : undefined,
            notInterestedReason:
              connectedOption === "not_interested"
                ? notInterestedReason || undefined
                : undefined
          })
        });

        if (!response.ok) {
          const payload = await readJson<{ error?: string }>(response);
          throw new Error(payload?.error ?? "Failed to add interaction");
        }
      }

      setInteractionForm({ type: interactionForm.type, notes: "" });
      setCallLevel("");
      setConnectedOption("");
      setInterestedStream("");
      setInterestLevel("");
      setNextAction("");
      setInterestedFollowup("");
      setInterestedRemarks("");
      setNotConnectedFollowup("");
      setNotInterestedReason("");
      setNotInterestedRemarks("");
      setCallFreeNotes("");
      await loadInteractions();

      if (callListId && leadId) {
        await fetch(`/api/call-lists/${callListId}/items/${leadId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "done" }),
        });
      }

      // Logic for Save & Next
      if (isStaffMobile || fromCallList) { // Apply to mobile staff OR if coming from a call list
        const response = await fetch(`/api/leads/next?currentId=${leadId}`);
        if (response.ok) {
          const payload = await readJson<{ data?: Lead | null }>(response);
          if (payload?.data?.id) {
            router.push(`/leads/${payload.data.id}?fromCallList=${fromCallList}&callListId=${callListId}`);
            return;
          } else if (fromCallList && callListId) {
            // Call list exhausted, redirect to My Call List page with a message
            alert("You have completed all leads in this call list!");
            router.push(`/call-lists/my?callListId=${callListId}`);
            return;
          }
        }
        router.push("/leads"); // Default fallback if no next lead and not from call list or call list is exhausted but no callListId
      }
    } catch (err) {
      setInteractionError(
        err instanceof Error ? err.message : "Unknown error"
      );
    }
  };

  const toDateAfterDays = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() + Math.max(1, Math.round(days)));
    return date.toISOString().slice(0, 10);
  };

  const mapActionToOption = (value: string): "" | "Walk in" | "Call back" | "Others" => {
    const normalized = value.trim().toLowerCase();
    if (normalized.includes("visit") || normalized.includes("walk")) return "Walk in";
    if (normalized.includes("call")) return "Call back";
    return "Others";
  };

  const handleGenerateNextBestAction = async () => {
    if (!form) return;

    setNbaLoading(true);
    setNbaError(null);
    try {
      const schoolName =
        form.schoolId != null
          ? schools.find((school) => school.id === form.schoolId)?.name ??
            form.schoolName ??
            ""
          : form.schoolName ?? "";

      const notesContext = [buildCallNotes(), interactionForm.notes, form.comments ?? ""]
        .map((item) => item.trim())
        .filter(Boolean)
        .join("\n\n");
      const interactionSummary = interactions.length
        ? interactions
            .slice()
            .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
            .map((item) => {
              const date = item.createdAt
                ? new Date(item.createdAt).toISOString().slice(0, 10)
                : "unknown-date";
              const note = item.notes?.trim() || "No notes";
              return `${date}: ${note}`;
            })
            .join("\n")
        : "No previous interactions.";

      const response = await fetch("/api/next-best-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes: notesContext || "No recent notes available.",
          school: schoolName || "Unknown school",
          school_id: form.schoolId ?? undefined,
          interest_level: interestLevel || connectedOption || "unknown",
          call_level: callLevel || "unknown",
          interactions_summary: interactionSummary
        })
      });

      const payload = await readJson<NextBestActionResult & { error?: string }>(response);
      if (!response.ok || !payload || payload.error) {
        throw new Error(payload?.error ?? "Failed to generate next best action");
      }

      const result: NextBestActionResult = {
        next_action: payload.next_action,
        reason: payload.reason,
        followup_days: payload.followup_days,
        priority: payload.priority
      };

      setNbaResult(result);
      const followupDate = toDateAfterDays(result.followup_days);
      setInterestedFollowup(followupDate);
      setNotConnectedFollowup(followupDate);
      setNextAction(mapActionToOption(result.next_action));
      setForm((prev) => ({
        ...prev,
        followupDate
      }));
    } catch (err) {
      setNbaResult(null);
      setNbaError(err instanceof Error ? err.message : "Failed to generate action");
    } finally {
      setNbaLoading(false);
    }
  };

  return (
    <div
      className={`grid ${isStaffMobile ? "mobile-staff" : ""}`}
      style={{ gap: 24 }}
    >
      <div className="actions spread">
        <div>
          <h1 className="page-title">Lead Detail</h1>
          <p className="page-subtitle">Lead ID: {leadId}</p>
        </div>
        <div className="actions">
          {fromCallList && callListId ? (
            <Link className="chip" href={`/call-lists/my?callListId=${callListId}`}>
              Back to Call List
            </Link>
          ) : (
            <Link className="chip" href="/leads">
              Back to Leads
            </Link>
          )}
          <Link className="chip" href="/leads">
            Dashboard
          </Link>
        </div>
      </div>

      {!currentUser ? (
        <AuthCard auth={auth} />
      ) : leadId === null ? (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Lead not found</h2>
          <p className="muted">The lead ID in the URL is invalid.</p>
          <div className="actions">
            <Link className="chip" href="/leads">
              Back to Leads
            </Link>
          </div>
        </div>
      ) : (
        <>
          {form ? (
            <div className="card">
              {callListItem && (
                <div className="card soft" style={{ marginBottom: 16 }}>
                  <p className="muted" style={{ margin: 0 }}>
                    Call List Status: <span className={`status-pill ${callListItem.status === 'done' ? 'closed' : 'new'}`}>{callListItem.status}</span>
                  </p>
                </div>
              )}
              <div className="lead-hero">
                <div className="lead-avatar">
                  {form?.name?.slice(0, 2).toUpperCase() ?? "LD"}
                </div>
                <div className="lead-meta">
                  <strong>{form?.name ?? "Lead"}</strong>
                  <div className="muted">
                    {form?.schoolId
                      ? schools.find((school) => school.id === form.schoolId)
                          ?.name ?? "—"
                      : "—"}
                  </div>
                  <div>
                    <span
                      className={`status-pill ${getStatusClass(
                        form?.status ?? "new"
                      )}`}
                    >
                      {form?.status ?? "new"}
                    </span>
                  </div>
                </div>
              </div>
              <div className="divider" />
              <p className="muted">
                Last processed:{" "}
                {lead?.lastProcessedAt
                  ? new Date(lead.lastProcessedAt).toLocaleString()
                  : "—"}
              </p>
            <div className="grid">
              {isAdmin ? (
                <form onSubmit={handleSubmit} className="grid" style={{ gap: 16 }}>
                  <div className="grid grid-2">
                    <div>
                      <label>School</label>
                      <select
                        value={form?.schoolId ?? ""}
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
                        value={form?.name ?? ""}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            name: event.target.value
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label>Gender</label>
                      <select
                        value={form?.gender ?? ""}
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
                        value={form?.phone ?? ""}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            phone: event.target.value
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label>Parent Name</label>
                      <input
                        value={form?.parentName ?? ""}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            parentName: event.target.value
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label>Status</label>
                      <select
                        value={form?.status ?? "new"}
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
                        value={form?.followupDate ?? ""}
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
                        value={form?.sourceOfData ?? ""}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            sourceOfData: event.target.value
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label>Assigned to</label>
                      <select
                        value={form?.assignedUserId ?? ""}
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
                  </div>
                  <div>
                    <label>Comments</label>
                    <textarea
                      value={form?.comments ?? ""}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          comments: event.target.value
                        }))
                      }
                    />
                  </div>
                  {form?.phone && (
                    <div className="actions">
                      <a href={`tel:${form.phone}`}>
                        <button className="blue" type="button">
                          Tap to call
                        </button>
                      </a>
                    </div>
                  )}
                  {error && <p className="muted">{error}</p>}
                  <div className="actions" style={{ marginTop: 12 }}>
                    <button className="primary" type="submit" disabled={loading}>
                      {loading ? "Saving..." : "Save Lead Details"}
                    </button>
                    <button
                      className="danger"
                      type="button"
                      onClick={handleDelete}
                      style={{ background: "#ef4444", color: "#fff" }}
                    >
                      Delete Lead
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {isStaffMobile ? (
                    <div className="grid" style={{ gap: 14 }}>
                      <div className="grid grid-2">
                        <div className="field-readonly">
                          <span>School</span>
                          <strong>
                            {form?.schoolId
                              ? schools.find((school) => school.id === form.schoolId)
                                  ?.name ?? "—"
                              : "—"}
                          </strong>
                        </div>
                        <div className="field-readonly">
                          <span>Name</span>
                          <strong>{form?.name ?? "—"}</strong>
                        </div>
                        <div className="field-readonly">
                          <span>Gender</span>
                          <strong>{form?.gender ?? "—"}</strong>
                        </div>
                        <div className="field-readonly">
                          <span>Phone</span>
                          <strong>{form?.phone ?? "—"}</strong>
                        </div>
                        <div className="field-readonly">
                          <span>Parent Name</span>
                          <strong>{form?.parentName ?? "—"}</strong>
                        </div>
                        <div className="field-readonly">
                          <span>Source</span>
                          <strong>{form?.sourceOfData ?? "—"}</strong>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-2">
                      <div className="field-readonly">
                        <span>School</span>
                        <strong>
                          {form?.schoolId
                            ? schools.find((school) => school.id === form.schoolId)
                                ?.name ?? "—"
                            : "—"}
                        </strong>
                      </div>
                      <div className="field-readonly">
                        <span>Name</span>
                        <strong>{form?.name ?? "—"}</strong>
                      </div>
                      <div className="field-readonly">
                        <span>Gender</span>
                        <strong>{form?.gender ?? "—"}</strong>
                      </div>
                      <div className="field-readonly">
                        <span>Phone</span>
                        <strong>{form?.phone ?? "—"}</strong>
                      </div>
                      <div className="field-readonly">
                        <span>Parent Name</span>
                        <strong>{form?.parentName ?? "—"}</strong>
                      </div>
                      <div className="field-readonly">
                        <span>Source of Data</span>
                        <strong>{form?.sourceOfData ?? "—"}</strong>
                      </div>
                      <div>
                        <label>Status</label>
                        <select
                          value={form?.status ?? "new"}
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
                          value={form?.followupDate ?? ""}
                          onChange={(event) =>
                            setForm((prev) => ({
                              ...prev,
                              followupDate: event.target.value
                            }))
                          }
                        />
                      </div>
                    </div>
                  )}
                  {!isStaffMobile && (
                    <div>
                      <label>Comments</label>
                      <textarea
                        value={form?.comments ?? ""}
                        disabled
                      />
                    </div>
                  )}
                  {form?.phone && (
                    <div className="actions" style={{ marginTop: 12 }}>
                      <a href={`tel:${form.phone}`}>
                        <button className="blue" type="button">
                          Tap to call
                        </button>
                      </a>
                    </div>
                  )}
                  {error && <p className="muted">{error}</p>}
                </>
              )}
            </div>
            </div>
          ) : (
            <div className="card">
              <p className="muted">
                {loading ? "Loading lead details..." : error ?? "Lead unavailable."}
              </p>
            </div>
          )}

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Feedback & Notes</h2>
            <form className="grid" onSubmit={handleAddInteraction}>
              <div className="chip-row">
                {interactionTypes.map((type) => (
                  <button
                    key={type}
                    type="button"
                    className={`chip active ${
                      type === interactionForm.type ? "orange" : "gray"
                    }`}
                    onClick={() =>
                      setInteractionForm((prev) => ({ ...prev, type }))
                    }
                  >
                    {type.toUpperCase()}
                  </button>
                ))}
              </div>
              {interactionForm.type === "call" && (
                <div className="grid" style={{ gap: 12 }}>
                  <div>
                    <div className="actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
                      <label style={{ marginBottom: 0 }}>AI assistant</label>
                      <button
                        className="secondary"
                        type="button"
                        onClick={handleGenerateNextBestAction}
                        disabled={nbaLoading || !form}
                      >
                        {nbaLoading ? "Generating..." : "Generate Next Best Action"}
                      </button>
                    </div>
                    {nbaError && (
                      <p className="muted" style={{ marginTop: 8 }}>
                        {nbaError}
                      </p>
                    )}
                    {nbaResult && (
                      <div className="card soft" style={{ marginTop: 8 }}>
                        <p style={{ margin: 0 }}>
                          <strong>Action:</strong> {nbaResult.next_action}
                        </p>
                        <p style={{ margin: "6px 0 0" }}>
                          <strong>Reason:</strong> {nbaResult.reason}
                        </p>
                        <p style={{ margin: "6px 0 0" }}>
                          <strong>Follow-up (days):</strong> {nbaResult.followup_days}
                        </p>
                        <p style={{ margin: "6px 0 0" }}>
                          <strong>Priority:</strong> {nbaResult.priority}
                        </p>
                        <p style={{ margin: "6px 0 0" }}>
                          <strong>Auto follow-up date:</strong> {toDateAfterDays(nbaResult.followup_days)}
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label>Call level</label>
                    <div className="chip-row">
                      {[
                        { key: "connected", label: "Connected" },
                        { key: "not_connected", label: "Not connected" },
                        { key: "wrong_number", label: "Wrong number" }
                      ].map((option) => (
                        <button
                          key={option.key}
                          type="button"
                          className={`chip ${callLevel === option.key ? "active orange" : "light"}`}
                          onClick={() =>
                            setCallLevel(option.key as typeof callLevel)
                          }
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {callLevel === "not_connected" && (
                    <div>
                      <label>Follow-up date</label>
                      <input
                        type="date"
                        value={notConnectedFollowup}
                        onChange={(event) =>
                          setNotConnectedFollowup(event.target.value)
                        }
                      />
                    </div>
                  )}

                  {callLevel === "connected" && (
                    <>
                      <div>
                        <label>Connected option</label>
                        <div className="chip-row">
                          {[
                            { key: "interested", label: "Interested" },
                            { key: "callback", label: "Call back again" },
                            { key: "not_interested", label: "Not interested" }
                          ].map((option) => (
                            <button
                              key={option.key}
                              type="button"
                              className={`chip ${connectedOption === option.key ? "active orange" : "light"}`}
                              onClick={() =>
                                setConnectedOption(option.key as typeof connectedOption)
                              }
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {connectedOption === "interested" && (
                        <div className="grid grid-2">
                          <div>
                            <label>Stream</label>
                            <select
                              value={interestedStream}
                              onChange={(event) =>
                                setInterestedStream(event.target.value)
                              }
                            >
                              <option value="">Select</option>
                              <option value="MPC">MPC</option>
                              <option value="BiPC">BiPC</option>
                              <option value="Not decided">Not decided</option>
                              <option value="Others">Others</option>
                            </select>
                          </div>
                          <div>
                            <label>Level of interest</label>
                            <select
                              value={interestLevel}
                              onChange={(event) =>
                                setInterestLevel(event.target.value)
                              }
                            >
                              <option value="">Select</option>
                              <option value="Positive">Positive</option>
                              <option value="Warm">Warm</option>
                            </select>
                          </div>
                          <div>
                            <label>Next action</label>
                            <select
                              value={nextAction}
                              onChange={(event) =>
                                setNextAction(event.target.value)
                              }
                            >
                              <option value="">Select</option>
                              <option value="Walk in">Walk in</option>
                              <option value="Call back">Call back</option>
                              <option value="Others">Others</option>
                            </select>
                          </div>
                          <div>
                            <label>Follow-up date</label>
                            <input
                              type="date"
                              value={interestedFollowup}
                              onChange={(event) =>
                                setInterestedFollowup(event.target.value)
                              }
                            />
                          </div>
                          <div style={{ gridColumn: "1 / -1" }}>
                            <label>Remarks</label>
                            <input
                              value={interestedRemarks}
                              onChange={(event) =>
                                setInterestedRemarks(event.target.value)
                              }
                              placeholder="Add remarks"
                            />
                          </div>
                        </div>
                      )}

                      {connectedOption === "callback" && (
                        <div>
                          <label>Follow-up date</label>
                          <input
                            type="date"
                            value={interestedFollowup}
                            onChange={(event) =>
                              setInterestedFollowup(event.target.value)
                            }
                          />
                        </div>
                      )}

                      {connectedOption === "not_interested" && (
                        <div className="grid grid-2">
                          <div>
                            <label>Feedback options</label>
                            <select
                              value={notInterestedReason}
                              onChange={(event) =>
                                setNotInterestedReason(event.target.value)
                              }
                            >
                              <option value="">Select</option>
                              <option value="Other streams">
                                Other streams
                              </option>
                              <option value="Admission done at other college">
                                Admission done at other college
                              </option>
                              <option value="Hostel or other branch of NANO">
                                Hostel or other branch of NANO
                              </option>
                              <option value="Others">Others</option>
                            </select>
                          </div>
                          <div>
                            <label>Remarks</label>
                            <input
                              value={notInterestedRemarks}
                              onChange={(event) =>
                                setNotInterestedRemarks(event.target.value)
                              }
                              placeholder="Mention the feedback"
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <div>
                    <label>Additional notes</label>
                    <textarea
                      value={callFreeNotes}
                      onChange={(event) => setCallFreeNotes(event.target.value)}
                      placeholder="Optional notes..."
                    />
                  </div>
                </div>
              )}
              <div>
                <label>Interaction notes</label>
                <textarea
                  value={
                    interactionForm.type === "call"
                      ? buildCallNotes()
                      : interactionForm.notes
                  }
                  onChange={(event) =>
                    setInteractionForm((prev) => ({
                      ...prev,
                      notes: event.target.value
                    }))
                  }
                  placeholder="Add call notes, next steps, or feedback..."
                />
              </div>
              {isStaffMobile && (
                <div>
                  <label>Lead Status</label>
                  <div className="chip-row">
                    {statusOptions.map((status) => (
                      <button
                        key={status}
                        type="button"
                        className={`chip ${form?.status === status ? "active orange" : "light"}`}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            status
                          }))
                        }
                      >
                        {status.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="actions">
                <button
                  className={`primary ${isStaffMobile ? "full-width" : ""}`}
                  type="submit"
                >
                  {isStaffMobile ? "Save & Next" : "Save changes"}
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
        </>
      )}
    </div>
  );
}
