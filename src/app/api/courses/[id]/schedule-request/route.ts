import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireTeacher } from "@/lib/auth-guards";

const requestSchema = z.object({
  dailyAutoStartEnabled: z.boolean().default(true),
  dailyStartTime: z
    .string()
    .regex(/^\d{1,2}:\d{2}(:\d{2})?$/, "Use HH:MM (24-hour IST) format."),
  durationMinutes: z.coerce.number().int().min(10).max(360).default(60),
  activeDays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  startDate: z.string().optional().nullable(),
  reason: z.string().trim().max(500).optional().default(""),
});

function isMissingTable(err: { code?: string; message?: string } | null): boolean {
  return Boolean(
    err && (err.code === "42P01" || (err.message ?? "").includes("course_schedule_requests"))
  );
}

function normalizeHhmm(raw: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(raw.trim());
  if (!m) return "19:00";
  return `${m[1]!.padStart(2, "0")}:${m[2]!}`;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id: courseId } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data, error: qErr } = await sb
      .from("course_schedule_requests")
      .select("*")
      .eq("course_id", courseId)
      .order("created_at", { ascending: false })
      .limit(10);

    if (isMissingTable(qErr)) return jsonNoStore({ tableReady: false, requests: [] });
    if (qErr) throw new Error(qErr.message);

    const rows = (data ?? []).filter(
      (r) => session.role === "admin" || String(r.teacher_id) === session.userId
    );
    return jsonNoStore({ tableReady: true, requests: rows });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load requests." },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id: courseId } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid schedule request." },
      { status: 400 }
    );
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: course } = await sb
      .from("courses")
      .select("id, teacher_id, title, code")
      .eq("id", courseId)
      .maybeSingle();

    if (!course) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }
    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json(
        { error: "You can only request schedule changes for courses assigned to you." },
        { status: 403 }
      );
    }

    const d = parsed.data;
    const rawStart = d.startDate?.trim();
    const parsedStart = rawStart
      ? new Date(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(rawStart)
            ? `${rawStart.length === 16 ? `${rawStart}:00` : rawStart}+05:30`
            : rawStart
        )
      : null;
    const safeStartIso =
      parsedStart && !Number.isNaN(parsedStart.getTime()) ? parsedStart.toISOString() : null;

    // Supersede any older PENDING request for this course so admin sees only the latest
    await sb
      .from("course_schedule_requests")
      .update({
        status: "REJECTED",
        admin_note: "Replaced by a newer request from teacher.",
        updated_at: new Date().toISOString(),
      })
      .eq("course_id", courseId)
      .eq("teacher_id", session.userId)
      .eq("status", "PENDING");

    const { data: created, error: insErr } = await sb
      .from("course_schedule_requests")
      .insert({
        course_id: courseId,
        teacher_id: session.userId,
        requested_daily_auto_start: d.dailyAutoStartEnabled,
        requested_start_time: normalizeHhmm(d.dailyStartTime),
        requested_duration_minutes: d.durationMinutes,
        requested_active_days: Array.from(new Set(d.activeDays)).sort(),
        requested_start_date: safeStartIso,
        reason: d.reason || null,
        status: "PENDING",
      })
      .select("*")
      .single();

    if (isMissingTable(insErr)) {
      return NextResponse.json(
        {
          error:
            "Please ask admin to run the course_schedule_requests SQL migration in Supabase first.",
        },
        { status: 503 }
      );
    }
    if (insErr || !created) {
      throw new Error(insErr?.message ?? "Failed to submit schedule request.");
    }

    return jsonNoStore({ ok: true, request: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit schedule request." },
      { status: 500 }
    );
  }
}
