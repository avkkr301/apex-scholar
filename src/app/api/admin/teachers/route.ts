import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { mapProfile } from "@/lib/mappers";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";
import type { SafeUser } from "@/lib/types";

const createTeacherSchema = z.object({
  name: z.string().trim().min(2, "Teacher name is required.").max(100),
  email: z.string().trim().email("Valid email address is required."),
  mobile: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{10}$/.test(v), "Enter a valid 10-digit mobile number (or leave blank).")
    .optional()
    .default(""),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters.")
    .max(72),
  subjectSpecialty: z.string().trim().max(120).optional().default(""),
  qualification: z.string().trim().max(120).optional().default(""),
  experienceYears: z.coerce.number().int().min(0).max(60).optional().default(0),
  bio: z.string().trim().max(600).optional().default(""),
});

export interface AdminTeacherRow extends SafeUser {
  active: boolean;
  totalClasses: number;
  liveClasses: number;
}

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();
    const { data: profiles, error: pErr } = await sb
      .from("profiles")
      .select("*")
      .eq("role", "teacher")
      .order("created_at", { ascending: false });

    if (pErr) throw new Error(pErr.message);

    // Fetch live class counts (gracefully ignore if table isn't migrated yet)
    const totalMap = new Map<string, number>();
    const liveMap = new Map<string, number>();
    const { data: classes, error: cErr } = await sb
      .from("live_classes")
      .select("teacher_id, status");
    if (!cErr && classes) {
      for (const c of classes) {
        const tid = String(c.teacher_id);
        totalMap.set(tid, (totalMap.get(tid) ?? 0) + 1);
        if (c.status === "LIVE") {
          liveMap.set(tid, (liveMap.get(tid) ?? 0) + 1);
        }
      }
    }

    // Check auth active/banned state
    const activeMap = new Map<string, boolean>();
    try {
      const { data: usersRes } = await sb.auth.admin.listUsers({ perPage: 1000 });
      for (const u of usersRes?.users ?? []) {
        const bannedUntil = (u as { banned_until?: string | null }).banned_until;
        const isBanned = bannedUntil ? new Date(bannedUntil).getTime() > Date.now() : false;
        activeMap.set(u.id, !isBanned);
      }
    } catch {
      // Fallback to active=true if listUsers fails
    }

    const teachers: AdminTeacherRow[] = (profiles ?? []).map((row) => {
      const base = mapProfile(row as Record<string, unknown>);
      return {
        ...base,
        active: activeMap.get(base.id) ?? true,
        totalClasses: totalMap.get(base.id) ?? 0,
        liveClasses: liveMap.get(base.id) ?? 0,
      };
    });

    return jsonNoStore({ teachers });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load teachers." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = createTeacherSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid teacher details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const normalizedEmail = d.email.toLowerCase();

  try {
    const sb = getSupabaseAdmin();

    // 1) Create Auth user (ONLY admin can create teacher accounts!)
    const { data: created, error: authErr } = await sb.auth.admin.createUser({
      email: normalizedEmail,
      password: d.password,
      email_confirm: true,
      user_metadata: {
        name: d.name,
        mobile: d.mobile || "",
        role: "teacher",
      },
    });

    if (authErr || !created.user) {
      return NextResponse.json(
        { error: authErr?.message ?? "Failed to create teacher login." },
        { status: 400 }
      );
    }

    const teacherId = created.user.id;

    // 2) Upsert profile strictly with role = 'teacher' (retry without optional cols if schema isn't migrated yet)
    const profilePayload: Record<string, unknown> = {
      id: teacherId,
      role: "teacher",
      name: d.name,
      email: normalizedEmail,
      mobile: d.mobile || "",
      subject_specialty: d.subjectSpecialty || null,
      qualification: d.qualification || null,
      experience_years: d.experienceYears ?? 0,
      bio: d.bio || null,
      updated_at: new Date().toISOString(),
    };

    let { data: prof, error: profErr } = await sb
      .from("profiles")
      .upsert(profilePayload, { onConflict: "id" })
      .select("*")
      .single();

    if (profErr) {
      const msg = profErr.message ?? "";
      if (msg.includes("teacher") && msg.includes("enum")) {
        // Roll back created auth user so no orphan remains
        await sb.auth.admin.deleteUser(teacherId).catch(() => null);
        return NextResponse.json(
          {
            error:
              "Please run the latest SQL migration to add the 'teacher' role to public.user_role first.",
          },
          { status: 503 }
        );
      }
      if (
        msg.includes("subject_specialty") ||
        msg.includes("qualification") ||
        msg.includes("experience_years") ||
        msg.includes("bio")
      ) {
        delete profilePayload.subject_specialty;
        delete profilePayload.qualification;
        delete profilePayload.experience_years;
        delete profilePayload.bio;
        const retry = await sb
          .from("profiles")
          .upsert(profilePayload, { onConflict: "id" })
          .select("*")
          .single();
        prof = retry.data;
        profErr = retry.error;
      }
    }

    if (profErr || !prof) {
      await sb.auth.admin.deleteUser(teacherId).catch(() => null);
      return NextResponse.json(
        { error: profErr?.message ?? "Failed to create teacher profile." },
        { status: 500 }
      );
    }

    return jsonNoStore(
      {
        teacher: {
          ...mapProfile(prof as Record<string, unknown>),
          active: true,
          totalClasses: 0,
          liveClasses: 0,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create teacher." },
      { status: 500 }
    );
  }
}
