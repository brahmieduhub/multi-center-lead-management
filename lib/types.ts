export type LeadStatus = "new" | "qualified" | "contacted" | "closed" | "lost";
export type InteractionType = "call" | "email" | "meeting" | "note" | "sms";
export type UserRole = "admin" | "staff";

export type Lead = {
  id: number;
  name: string;
  email: string | null;
  company: string | null;
  phone: string | null;
  status: LeadStatus;
  source: string | null;
  notes: string | null;
  assignedUserId: number | null;
  createdAt: string;
  updatedAt: string;
};

export type LeadInput = {
  name: string;
  email?: string;
  company?: string;
  phone?: string;
  status?: LeadStatus;
  source?: string;
  notes?: string;
  assignedUserId?: number | null;
};

export type Interaction = {
  id: number;
  leadId: number;
  type: InteractionType;
  notes: string;
  createdAt: string;
};

export type InteractionInput = {
  type: InteractionType;
  notes: string;
};

export type User = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
};

export type UserInput = {
  name: string;
  email: string;
  role?: UserRole;
  password?: string;
};

const statusValues: LeadStatus[] = [
  "new",
  "qualified",
  "contacted",
  "closed",
  "lost"
];

const toOptionalString = (value: unknown) => {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : "";
};

export const normalizeLeadInput = (payload: unknown) => {
  if (!payload || typeof payload !== "object") {
    return { error: "Invalid payload" };
  }

  const data = payload as Record<string, unknown>;
  const name = toOptionalString(data.name);

  if (!name) {
    return { error: "Name is required" };
  }

  const statusValue = toOptionalString(data.status) as LeadStatus | undefined;
  if (statusValue && !statusValues.includes(statusValue)) {
    return { error: "Invalid status" };
  }

  const assignedValueRaw = data.assignedUserId;
  const assignedUserId =
    assignedValueRaw === null || assignedValueRaw === undefined
      ? undefined
      : Number(assignedValueRaw);

  if (assignedUserId !== undefined && Number.isNaN(assignedUserId)) {
    return { error: "Invalid assigned user" };
  }

  return {
    value: {
      name,
      email: toOptionalString(data.email),
      company: toOptionalString(data.company),
      phone: toOptionalString(data.phone),
      status: statusValue,
      source: toOptionalString(data.source),
      notes: toOptionalString(data.notes),
      assignedUserId
    } satisfies LeadInput
  };
};

export const getDefaultStatus = (value?: LeadStatus) => value ?? "new";

const interactionTypes: InteractionType[] = [
  "call",
  "email",
  "meeting",
  "note",
  "sms"
];

export const normalizeInteractionInput = (payload: unknown) => {
  if (!payload || typeof payload !== "object") {
    return { error: "Invalid payload" };
  }

  const data = payload as Record<string, unknown>;
  const typeValue = toOptionalString(data.type) as InteractionType | undefined;
  const notes = toOptionalString(data.notes);

  if (!typeValue || !interactionTypes.includes(typeValue)) {
    return { error: "Invalid interaction type" };
  }

  if (!notes) {
    return { error: "Notes are required" };
  }

  return {
    value: {
      type: typeValue,
      notes
    } satisfies InteractionInput
  };
};

const roleValues: UserRole[] = ["admin", "staff"];

export const normalizeUserInput = (
  payload: unknown,
  requirePassword = true
) => {
  if (!payload || typeof payload !== "object") {
    return { error: "Invalid payload" };
  }

  const data = payload as Record<string, unknown>;
  const name = toOptionalString(data.name);
  const email = toOptionalString(data.email);
  const roleValue = toOptionalString(data.role) as UserRole | undefined;
  const password = toOptionalString(data.password);

  if (!name) {
    return { error: "Name is required" };
  }

  if (!email) {
    return { error: "Email is required" };
  }

  if (roleValue && !roleValues.includes(roleValue)) {
    return { error: "Invalid role" };
  }

  if (requirePassword && !password) {
    return { error: "Password is required" };
  }

  return {
    value: {
      name,
      email,
      role: roleValue,
      password
    } satisfies UserInput
  };
};
