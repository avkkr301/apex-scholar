import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAuthClient } from "@/lib/supabase";
import { getUserById } from "@/lib/repo";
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
      return NextResponse.json(
        { error: "Please enter a valid email and password." },
        { status: 400 }
      );
    }

    const sbAuth = getSupabaseAuthClient();
    const { data, error } = await sbAuth.auth.signInWithPassword({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
    });

    if (error || !data.user) {
      const msg = (error?.message ?? "").toLowerCase();
      if (msg.includes("banned") || msg.includes("disabled")) {
        return NextResponse.json(
          {
            error:
              "Your account has been disabled by the administrator. Please contact support.",
          },
          { status: 403 }
        );
      }
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const profile = await getUserById(data.user.id);
    if (!profile) {
      return NextResponse.json(
        { error: "User profile not found in database." },
        { status: 404 }
      );
    }

    if (parsed.data.role === "admin" && profile.role !== "admin") {
      return NextResponse.json(
        { error: "This account does not have admin privileges." },
        { status: 403 }
      );
    }

    await setSessionCookie(
      {
        userId: profile.id,
        role: profile.role,
        email: profile.email,
        name: profile.name,
      },
      isHttpsRequest(req)
    );

    return jsonNoStore({ user: profile });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed. Please try again." },
      { status: 500 }
    );
  }
}
