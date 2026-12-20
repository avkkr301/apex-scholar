import { NextResponse } from "next/server";
import { z } from "zod";
import { readDb, sanitizeUser } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { setSessionCookie } from "@/lib/session";
import { isHttpsRequest, jsonNoStore } from "@/lib/auth-guards";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  role: z.enum(["student", "admin"]).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid email and password." }, { status: 400 });
    }

    const db = readDb();
    const user = db.users.find(
      (u) => u.email.toLowerCase() === parsed.data.email.toLowerCase()
    );

    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    if (parsed.data.role === "admin" && user.role !== "admin") {
      return NextResponse.json({ error: "This account does not have admin privileges." }, { status: 403 });
    }

    await setSessionCookie(
      {
        userId: user.id,
        role: user.role,
        email: user.email,
        name: user.name,
      },
      isHttpsRequest(req)
    );

    return jsonNoStore({ user: sanitizeUser(user) });
  } catch {
    return NextResponse.json({ error: "Login failed. Please try again." }, { status: 500 });
  }
}
