export type LeadStatus = "new" | "in progress" | "closed" | "admitted";
export type InteractionType = "call" | "walkin";
export type UserRole = "super_admin" | "branch_admin" | "staff";

export type Branch = {
  id: number;
  code: string;
  name: string;
  createdAt: string;
};

export type UserBranch = {
  id: number;
  userId: number;
  branchId: number;
  createdAt: string;
};

export type Lead = {
  id: number;
  branchId: number;
  branchCode?: string | null;
  branchName?: string | null;
  schoolId: number | null;
  schoolName?: string | null;
  name: string;
  gender: "male" | "female" | null;
  email: string | null;
  phone: string | null;
  parentName: string | null;
  status: LeadStatus;
  followupDate: string | null;
  sourceOfData: string | null;
  comments: string | null;
  lastProcessedAt: string | null;
  assignedUserId: number | null;
  assignedDate: string | null;
  lastCallLevel?: string | null;
  /** Rule-based call priority (higher = contact sooner); set when listing with sort=priority */
  priorityScore?: number;
  createdAt: string;
  updatedAt: string;
};

export type LeadInput = {
  branchId?: number;
  schoolId?: number | null;
  schoolName?: string;
  name: string;
  gender?: "male" | "female";
  email?: string;
  phone?: string;
  parentName?: string;
  status?: LeadStatus;
  followupDate?: string;
  sourceOfData?: string;
  comments?: string;
  assignedUserId?: number | null;
  assignedDate?: string | null;
};

export type School = {
  id: number;
  name: string;
  category?: string | null;
  avgFees?: number | null;
  board?: string | null;
  area?: string | null;
  affordabilitySegment?: string | null;
  confidence?: number | null;
  promptContext?: Record<string, unknown> | null;
  promptVersion?: number;
  branchId?: number;
  branchCode?: string | null;
  branchName?: string | null;
};

export type Interaction = {
  id: number;
  leadId: number;
  type: InteractionType;
  notes: string;
  userId?: number | null;
  callLevel?: string | null;
  connectedOption?: string | null;
  stream?: string | null;
  interestLevel?: string | null;
  nextAction?: string | null;
  followupDate?: string | null;
  remarks?: string | null;
  notInterestedReason?: string | null;
  createdAt: string;
};

export type InteractionInput = {
  type: InteractionType;
  notes: string;
  callLevel?: string;
  connectedOption?: string;
  stream?: string;
  interestLevel?: string;
  nextAction?: string;
  followupDate?: string;
  remarks?: string;
  notInterestedReason?: string;
};

export type User = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  accessibleBranches?: Branch[];
  currentBranch?: Branch | null;
};

export type UserInput = {
  name: string;
  email: string;
  role?: UserRole;
  password?: string;
};

const statusValues: LeadStatus[] = ["new", "in progress", "closed", "admitted"];
const genderValues = ["male", "female"] as const;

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

  const genderRaw = toOptionalString(data.gender)?.toLowerCase();
  const genderValue = genderRaw
    ? genderRaw === "boy" || genderRaw === "male"
      ? "male"
      : genderRaw === "girl" || genderRaw === "female"
        ? "female"
        : undefined
    : undefined;
  if (genderRaw && !genderValue) {
    return { error: "Invalid gender" };
  }

  const schoolIdValueRaw = data.schoolId;
  const schoolId =
    schoolIdValueRaw === null || schoolIdValueRaw === undefined
      ? undefined
      : Number(schoolIdValueRaw);

  if (schoolId !== undefined && Number.isNaN(schoolId)) {
    return { error: "Invalid school id" };
  }

  const assignedValueRaw = data.assignedUserId;
  const assignedUserId =
    assignedValueRaw === null || assignedValueRaw === undefined
      ? undefined
      : Number(assignedValueRaw);

  if (assignedUserId !== undefined && Number.isNaN(assignedUserId)) {
    return { error: "Invalid assigned user" };
  }

  const followupRaw = toOptionalString(data.followupDate);
  const followupDate = followupRaw && followupRaw.length > 0 ? followupRaw : undefined;

  const assignedDateRaw = toOptionalString(data.assignedDate);
  const assignedDate = assignedDateRaw && assignedDateRaw.length > 0 ? assignedDateRaw : undefined;

  return {
    value: {
      schoolId,
      schoolName: toOptionalString(data.schoolName),
      name,
      gender: genderValue,
      email: toOptionalString(data.email),
      phone: toOptionalString(data.phone),
      parentName: toOptionalString(data.parentName),
      status: statusValue,
      followupDate,
      sourceOfData: toOptionalString(data.sourceOfData),
      comments: toOptionalString(data.comments),
      assignedUserId,
      assignedDate
    } satisfies LeadInput
  };
};

export const getDefaultStatus = (value?: LeadStatus) => value ?? "new";

const interactionTypes: InteractionType[] = ["call", "walkin"];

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

  const followupRaw = toOptionalString(data.followupDate);
  const followupDate = followupRaw && followupRaw.length > 0 ? followupRaw : undefined;

  return {
    value: {
      type: typeValue,
      notes,
      callLevel: toOptionalString(data.callLevel),
      connectedOption: toOptionalString(data.connectedOption),
      stream: toOptionalString(data.stream),
      interestLevel: toOptionalString(data.interestLevel),
      nextAction: toOptionalString(data.nextAction),
      followupDate,
      remarks: toOptionalString(data.remarks),
      notInterestedReason: toOptionalString(data.notInterestedReason)
    } satisfies InteractionInput
  };
};

const roleValues: UserRole[] = ["super_admin", "branch_admin", "staff"];

// Support legacy "admin" role in input, convert to branch_admin
const normalizeRole = (role?: string): UserRole | undefined => {
  if (!role) return undefined;
  if (role === "admin") return "branch_admin"; // Convert legacy admin to branch_admin
  return role as UserRole;
};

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
  const roleInput = toOptionalString(data.role);
  const roleValue = normalizeRole(roleInput);
  const password = toOptionalString(data.password);

  if (!name) {
    return { error: "Name is required" };
  }

  if (!email) {
    return { error: "Email is required" };
  }

  if (roleValue && !roleValues.includes(roleValue)) {
    return { error: `Invalid role. Must be one of: ${roleValues.join(", ")}` };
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

export type CallList = {
  id: number;
  name: string;
  userId: number;
  userName?: string;
  createdById: number;
  createdByName?: string;
  branchId: number;
  branchCode?: string | null;
  branchName?: string | null;
  isActive: boolean;
  itemCount?: number;
  completedCount?: number;
  createdAt: string;
  updatedAt: string;
};

export type CallListItem = {
  id: number;
  callListId: number;
  leadId: number;
  leadName?: string;
  leadPhone?: string;
  leadSchoolName?: string;
  sequence: number;
  status: "pending" | "done";
  completedAt: string | null;
  createdAt: string;
};

export type SubjectScore = {
  score: number;
  maxScore: number;
  percentage: number;
  topics?: Record<string, number>;
};

export type StudentAssessment = {
  id: number;
  studentId?: number | null;
  studentName: string;
  branchId?: number | null;
  branchName?: string | null;
  testName: string;
  testDate: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  subjectScores: Record<string, SubjectScore>;
  strengths: string[];
  weaknesses: string[];
  createdAt: string;
};

