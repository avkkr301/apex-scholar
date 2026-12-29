import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { mapProfile } from "@/lib/mappers";
import { jsonNoStore, requireTeacher } from "@/lib/auth-guards";

const profilePatchSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(100),
  mobile: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{10}$/.test(v), "Enter a valid 10-digit mobile number (or leave blank).")
    .optional()
    .default(""),
  subjectSpecialty: z.string().trim().max(120).optional().default(""),
  qualification: z.string().trim().max(120).optional().default(""),
  experienceYears: z.coerce.number().int().min(0).max(60).optional().default(0),
  bio: z.string().trim().max(600).optional().default(""),
});

export async function GET() {
  const { session, error } = await requireTeacher();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();
    const { data, error: fetchErr } = await sb
      .from("profiles")
      .select("*")
      .eq("id", session.userId)
      .single();

    if (fetchErr || !data) {
      return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    }

    return jsonNoStore({ user: mapProfile(data as Record<string, unknown>) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load profile." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = profilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile data." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  try {
    const sb = getSupabaseAdmin();
    const patch: Record<string, unknown> = {
      name: d.name,
      mobile: d.mobile || "",
      subject_specialty: d.subjectSpecialty || null,
      qualification: d.qualification || null,
      experience_years: d.experienceYears ?? 0,
      bio: d.bio || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error: updErr } = await sb
      .from("profiles")
      .update(patch)
      .eq("id", session.userId)
      .select("*")
      .single();

    if (updErr || !data) {
      throw new Error(updErr?.message ?? "Failed to update teacher profile.");
    }

    return jsonNoStore({ user: mapProfile(data as Record<string, unknown>) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update profile." },
      { status: 500 }
    );
  }
}
