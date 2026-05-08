import { NextResponse } from "next/server";
import { authenticateUser, createSessionForUser, setSessionCookie, verifyPassword } from "@/lib/auth";
import { hasPostgres, getDatabaseInfo, getUserByEmail } from "@/lib/db";

export const POST = async (request: Request) => {
  try {
    const payload = await request.json();
    const email = typeof payload?.email === "string" ? payload.email : "";
    const password = typeof payload?.password === "string" ? payload.password : "";

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password required" }, { status: 400 });
    }

    // Debug info
    const dbInfo = getDatabaseInfo();
    const hasDb = hasPostgres();

    if (!hasDb) {
      return NextResponse.json({
        error: "Database not configured",
        debug: {
          hasPostgres: hasDb,
          dbInfo,
          envVars: Object.keys(process.env).filter(k => k.includes('DATABASE') || k.includes('POSTGRES'))
        }
      }, { status: 500 });
    }

    // Check if user exists first
    const userRecord = await getUserByEmail(email);
    if (!userRecord) {
      return NextResponse.json({
        error: "Invalid credentials",
        debug: { step: "user_lookup", userFound: false, email }
      }, { status: 401 });
    }

    // Verify password
    const passwordHashFormat = userRecord.passwordHash?.includes(":") ? "hashed" : "plaintext_or_invalid";
    const passwordVerified = verifyPassword(password, userRecord.passwordHash);

    if (!passwordVerified) {
      console.error("Login failed - password verification failed:", {
        email,
        role: userRecord.role,
        hashFormat: passwordHashFormat,
        hashLength: userRecord.passwordHash?.length,
        hashPrefix: userRecord.passwordHash?.substring(0, 20) + "..."
      });
      return NextResponse.json({
        error: "Invalid credentials",
        debug: {
          step: "password_verification",
          userFound: true,
          hasPasswordHash: !!userRecord.passwordHash,
          passwordHashFormat,
          expectedPasswordForTestUsers: userRecord.email.startsWith("staff") ? "staff123" :
                                         userRecord.email.startsWith("admin") ? "admin123" : "unknown"
        }
      }, { status: 401 });
    }

    // Password verified, construct user object without password hash
    const { passwordHash, ...user } = userRecord;
    // user now contains id, email, role, name, etc.
    // No further authentication needed as we already have the user record.
    // Continue to create session for this user.


    const session = await createSessionForUser(user.id);
    await setSessionCookie(session.token);

    return NextResponse.json({
      data: {
        ...user,
        accessibleBranches: session.accessibleBranches,
        currentBranch: session.currentBranch
      }
    });
  } catch (error: any) {
    console.error("Login error:", error);
    return NextResponse.json({
      error: error?.message || "Login failed",
      stack: error?.stack,
      name: error?.name,
      code: error?.code
    }, { status: 500 });
  }
};
