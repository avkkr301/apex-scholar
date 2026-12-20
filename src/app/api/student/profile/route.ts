import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserById, updateUserProfile } from "@/lib/repo";
import { jsonNoStore, requireAuth, isHttpsRequest } from "@/lib/auth-guards";
import { setSessionCookie } from "@/lib/session";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "" ? null : v));

const profilePatchSchema = z.object({
  name: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  mobile: z.string().trim().regex(/^[0-9]{10}$/, "Enter a valid 10-digit mobile number"),
  dob: z
    .string()
    .trim()
    .optional()
    .refine(
      (v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v),
      "Date of birth must be in YYYY-MM-DD format"
    )
    .transform((v) => (v === undefined ? undefined : v === "" ? null : v)),
  gender: optionalText(40),
  college: optionalText(180),
  course: optionalText(100),
  branch: optionalText(120),
  yearSemester: optionalText(60),
  rollNo: optionalText(80),
  city: optionalText(80),
  state: optionalText(80),
});

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const user = await getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    return jsonNoStore({ user });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load profile." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = profilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile details." },
      { status: 400 }
    );
  }

  try {
    const updated = await updateUserProfile(session.userId, parsed.data);
    // Keep session cookie display name in sync if user updated their name
    await setSessionCookie(
      {
        userId: updated.id,
        role: updated.role,
        email: updated.email,
        name: updated.name,
      },
      isHttpsRequest(req)
    );
    return jsonNoStore({ user: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update profile." },
      { status: 500 }
    );
  }
}
