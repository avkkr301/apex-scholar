import crypto from "crypto";
import { cookies } from "next/headers";
import type { UserRole } from "./types";

const COOKIE_NAME = "exam_arena_session";

export interface SessionPayload {
  userId: string;
  role: UserRole;
  email: string;
  name: string;
  exp: number; // unix seconds
}

function getSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  // Deterministic serverless-safe fallback derived from Supabase service key (no filesystem writes!)
  const seed = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "exam-arena-local-fallback-2026";
  return crypto.createHash("sha256").update(`exam_arena_session:${seed}`).digest("hex");
}

function sign(data: string): string {
  return crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
}

export function encodeSessionToken(
  payload: Omit<SessionPayload, "exp">,
  ttlHours = 24 * 7
): string {
  const full: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlHours * 3600,
  };
  const body = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = sign(body);
  return `${body}.${sig}`;
}

export function decodeSessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = sign(body);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.userId || !parsed.role || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return decodeSessionToken(store.get(COOKIE_NAME)?.value);
}

export async function setSessionCookie(
  payload: Omit<SessionPayload, "exp">,
  isHttps = false
) {
  const token = encodeSessionToken(payload);
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps || process.env.FORCE_SECURE_COOKIES === "true",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}
