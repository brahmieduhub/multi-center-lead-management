import { cookies } from "next/headers";
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "crypto";
import {
  createSession,
  deleteSession,
  getSessionUser,
  getUserByEmail,
  getUserBranches,
  updateSessionBranch,
  userHasAccessToBranch
} from "./db";
import type { User } from "./types";

const SESSION_COOKIE = "session";
const SESSION_DAYS = 30;

export const createPasswordHash = (password: string) => {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
};

export const verifyPassword = (password: string, stored: string) => {
  const [salt, storedHash] = stored.split(":");
  if (!salt || !storedHash) {
    return false;
  }
  const hash = scryptSync(password, salt, 64);
  const storedBuffer = Buffer.from(storedHash, "hex");
  if (storedBuffer.length !== hash.length) {
    return false;
  }
  return timingSafeEqual(storedBuffer, hash);
};

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const getCurrentUser = async (): Promise<User | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) {
    return null;
  }
  return getSessionUser(hashToken(token));
};

export const createSessionForUser = async (userId: number) => {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  await createSession({ userId, tokenHash: hashToken(token), expiresAt });
  return { token, expiresAt };
};

export const clearSession = async () => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await deleteSession(hashToken(token));
  }
  cookieStore.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
};

export const setSessionCookie = async (token: string) => {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60
  });
};

export const authenticateUser = async (email: string, password: string) => {
  const userRecord = await getUserByEmail(email);
  if (!userRecord) {
    return null;
  }
  if (!verifyPassword(password, userRecord.passwordHash)) {
    return null;
  }
  const { passwordHash, ...user } = userRecord;
  return user;
};

export const switchBranch = async (branchId: number | null) => {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("Not authenticated");
  }
  
  // For super_admin and branch_admin, allow switching to any branch
  if (user.role === "super_admin" || user.role === "branch_admin") {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    if (token) {
      await updateSessionBranch(hashToken(token), branchId);
    }
    return;
  }

  // For non-super admins, verify they have access to the branch
  if (branchId !== null) {
    const hasAccess = await userHasAccessToBranch(user.id, branchId);
    if (!hasAccess) {
      throw new Error("No access to this branch");
    }
  } else {
    throw new Error("Must select a branch");
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await updateSessionBranch(hashToken(token), branchId);
  }
};

export const getCurrentBranch = async () => {
  const user = await getCurrentUser();
  return user?.currentBranch ?? null;
};
