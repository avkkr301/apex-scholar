import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { mapProfile } from "@/lib/mappers";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const patchTeacherSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  mobile: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{10}$/.test(v), "Enter a valid 10-digit mobile number (or leave blank).")
    .optional(),
  subjectSpecialty: z.string().trim().max(120).optional(),
  qualification: z.string().trim().max(120).optional(),
  experienceYears: z.coerce.number().int().min(0).max(60).optional(),
  bio: z.string().trim().max(600).optional(),
  active: z.boolean().optional(),
  newPassword: z.string().min(6).max(72).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = patchTeacherSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
      { status: 400 }
    );
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: existing } = await sb
      .from("profiles")
      .select("id, role")
      .eq("id", id)
      .maybeSingle();

    if (!existing || existing.role !== "teacher") {
      return NextResponse.json({ error: "Teacher account not found." }, { status: 404 });
    }

    const d = parsed.data;
    if (d.active !== undefined || d.newPassword) {
      const authPatch: { ban_duration?: string; password?: string } = {};
      if (d.active !== undefined) {
        authPatch.ban_duration = d.active ? "none" : "876000h";
      }
      if (d.newPassword) {
        authPatch.password = d.newPassword;
      }
      const { error: authErr } = await sb.auth.admin.updateUserById(id, authPatch);
      if (authErr) throw new Error(authErr.message);
    }

    const profilePatch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (d.name !== undefined) profilePatch.name = d.name;
    if (d.mobile !== undefined) profilePatch.mobile = d.mobile;
    if (d.subjectSpecialty !== undefined)
      profilePatch.subject_specialty = d.subjectSpecialty || null;
    if (d.qualification !== undefined)
      profilePatch.qualification = d.qualification || null;
    if (d.experienceYears !== undefined)
      profilePatch.experience_years = d.experienceYears;
    if (d.bio !== undefined) profilePatch.bio = d.bio || null;

    const { data: updated, error: updErr } = await sb
      .from("profiles")
      .update(profilePatch)
      .eq("id", id)
      .select("*")
      .single();

    if (updErr || !updated) {
      throw new Error(updErr?.message ?? "Failed to update teacher profile.");
    }

    let actualActive = d.active;
    if (actualActive === undefined) {
      const { data: uRes } = await sb.auth.admin.getUserById(id).catch(() => ({ data: null }));
      const bannedUntil = (uRes?.user as { banned_until?: string | null } | undefined)
        ?.banned_until;
      actualActive = !(bannedUntil && new Date(bannedUntil).getTime() > Date.now());
    }

    return jsonNoStore({
      teacher: {
        ...mapProfile(updated as Record<string, unknown>),
        active: actualActive,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update teacher." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data: existing } = await sb
      .from("profiles")
      .select("id, role")
      .eq("id", id)
      .maybeSingle();

    if (!existing || existing.role !== "teacher") {
      return NextResponse.json({ error: "Teacher account not found." }, { status: 404 });
    }

    const { error: delErr } = await sb.auth.admin.deleteUser(id);
    if (delErr) throw new Error(delErr.message);

    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete teacher." },
      { status: 500 }
    );
  }
}
