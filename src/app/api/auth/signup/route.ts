import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getUserByEmail, getUserById } from "@/lib/repo";
import { setSessionCookie } from "@/lib/session";
import { isHttpsRequest, jsonNoStore } from "@/lib/auth-guards";
import { linkReferralOnSignup } from "@/lib/referrals";

const signupSchema = z.object({
  name: z.string().trim().min(2, "Full name must be at least 2 characters"),
  email: z.string().trim().email("Enter a valid email address"),
  mobile: z.string().trim().regex(/^[0-9]{10}$/, "Enter a valid 10-digit mobile number"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  referralCode: z.string().trim().max(24).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid signup details" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const normalizedEmail = data.email.toLowerCase();

    const existing = await getUserByEmail(normalizedEmail);
    if (existing) {
      return NextResponse.json(
        {
          error: "An account with this email already exists. Please sign in instead.",
        },
        { status: 409 }
      );
    }

    const sb = getSupabaseAdmin();
    const { data: createdAuth, error: authErr } = await sb.auth.admin.createUser({
      email: normalizedEmail,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        name: data.name,
        mobile: data.mobile,
      },
    });

    if (authErr || !createdAuth.user) {
      return NextResponse.json(
        { error: authErr?.message ?? "Failed to create student account." },
        { status: 400 }
      );
    }

    const userId = createdAuth.user.id;
    const { error: profileErr } = await sb.from("profiles").upsert(
      {
        id: userId,
        role: "student",
        name: data.name,
        email: normalizedEmail,
        mobile: data.mobile,
        dob: null,
        gender: null,
        college: null,
        course: null,
        branch: null,
        year_semester: null,
        roll_no: null,
        city: null,
        state: null,
      },
      { onConflict: "id" }
    );

    if (profileErr) {
      return NextResponse.json(
        { error: "Account created, but failed to initialize profile. Please contact support." },
        { status: 500 }
      );
    }

    const profile = await getUserById(userId);

    if (data.referralCode) {
      await linkReferralOnSignup({ refereeId: userId, rawCode: data.referralCode });
    }

    await setSessionCookie(
      {
        userId,
        role: "student",
        email: normalizedEmail,
        name: data.name,
      },
      isHttpsRequest(req)
    );

    return jsonNoStore(
      {
        user: profile,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Signup failed. Please try again." },
      { status: 500 }
    );
  }
}
