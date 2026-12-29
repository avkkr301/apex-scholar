import { NextResponse } from "next/server";
import { getSession, type SessionPayload } from "./session";
import { isAuthUserActive } from "./repo";

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto === "https") return true;
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export async function requireAuth(): Promise<
  { session: SessionPayload; error?: never } | { session?: never; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return { error: NextResponse.json({ error: "Authentication required" }, { status: 401 }) };
  }
  if (session.role === "student" || session.role === "teacher") {
    const active = await isAuthUserActive(session.userId);
    if (!active) {
      return {
        error: NextResponse.json(
          { error: "Your account has been disabled by the administrator. Please contact support." },
          { status: 403 }
        ),
      };
    }
  }
  return { session };
}

export async function requireTeacher(): Promise<
  { session: SessionPayload; error?: never } | { session?: never; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return { error: NextResponse.json({ error: "Teacher login required" }, { status: 401 }) };
  }

  // Always check live role in DB if cookie isn't already teacher/admin (prevents stale student cookie conflicts!)
  let effectiveRole = session.role;
  if (effectiveRole !== "teacher" && effectiveRole !== "admin") {
    try {
      const { getUserById } = await import("./repo");
      const profile = await getUserById(session.userId);
      if (profile && (profile.role === "teacher" || profile.role === "admin")) {
        effectiveRole = profile.role;
      }
    } catch {
      // fall through to 403
    }
  }

  if (effectiveRole !== "teacher" && effectiveRole !== "admin") {
    return {
      error: NextResponse.json(
        { error: "Forbidden: Teacher or Admin access only" },
        { status: 403 }
      ),
    };
  }
  if (effectiveRole === "teacher") {
    const active = await isAuthUserActive(session.userId);
    if (!active) {
      return {
        error: NextResponse.json(
          { error: "Your teacher account has been disabled by the administrator." },
          { status: 403 }
        ),
      };
    }
  }
  return { session: { ...session, role: effectiveRole } };
}

export async function requireAdmin(): Promise<
  { session: SessionPayload; error?: never } | { session?: never; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return { error: NextResponse.json({ error: "Admin login required" }, { status: 401 }) };
  }
  if (session.role !== "admin") {
    return { error: NextResponse.json({ error: "Forbidden: Admin access only" }, { status: 403 }) };
  }
  return { session };
}

export function jsonNoStore(data: unknown, init?: ResponseInit): NextResponse {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
  return NextResponse.json(data, { ...init, headers });
}
