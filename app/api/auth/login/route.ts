import { NextResponse } from "next/server";
import { authenticateUser, createSessionForUser, setSessionCookie } from "@/lib/auth";

export const POST = async (request: Request) => {
  const payload = await request.json();
  const email = typeof payload?.email === "string" ? payload.email : "";
  const password = typeof payload?.password === "string" ? payload.password : "";

  if (!email || !password) {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }

  const user = await authenticateUser(email, password);
  if (!user) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const session = await createSessionForUser(user.id);
  setSessionCookie(session.token);

  return NextResponse.json({ data: user });
};
