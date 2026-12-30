import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  isMissingCoursesTable,
  mapCourse,
  syncDailyCourseClasses,
} from "@/lib/live-classes";
import { jsonNoStore, requireAdmin, requireTeacher } from "@/lib/auth-guards";

function parseCourseDate(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  // Interpret bare datetime-local values as IST (+05:30)
  const withTz =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)
      ? `${trimmed.length === 16 ? `${trimmed}:00` : trimmed}+05:30`
      : trimmed;
  const d = new Date(withTz);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function normalizeDailyTime(raw: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(raw.trim());
  if (!m) return "19:00";
  return `${m[1]!.padStart(2, "0")}:${m[2]!}`;
}

const patchCourseSchema = z.object({
  title: z.string().trim().min(3).optional(),
  subject: z.string().trim().min(2).optional(),
  description: z.string().trim().optional().nullable(),
  announcement: z.string().trim().optional().nullable(),
  teacherId: z.string().uuid().optional().nullable(),
  syncTeacherToActiveClasses: z.boolean().optional().default(true),
  dailyAutoStartEnabled: z.boolean().optional(),
  dailyStartTime: z
    .string()
    .regex(/^\d{1,2}:\d{2}(:\d{2})?$/, "Use HH:MM (24-hour IST) format.")
    .optional(),
  durationMinutes: z.coerce.number().int().min(10).max(360).optional(),
  activeDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  maxStudents: z.coerce.number().int().min(2).max(200).optional(),
  fee: z.coerce.number().min(0).max(500000).optional(),
  bannerImageUrl: z.string().trim().max(1500).optional().nullable(),
  startDate: z.string().optional().nullable(),
  registrationStartDate: z.string().optional().nullable(),
  registrationEndDate: z.string().optional().nullable(),
  status: z.enum(["UPCOMING", "ACTIVE", "COMPLETED", "ARCHIVED"]).optional(),
  visibleToStudents: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = patchCourseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid course update." },
      { status: 400 }
    );
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: existing, error: exErr } = await sb
      .from("courses")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (isMissingCoursesTable(exErr)) {
      return NextResponse.json({ error: "Courses table not initialized." }, { status: 503 });
    }
    if (!existing) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }

    const isAdmin = session.role === "admin";
    if (!isAdmin && existing.teacher_id !== session.userId) {
      return NextResponse.json(
        { error: "Only the assigned teacher or admin can update this course." },
        { status: 403 }
      );
    }

    const d = parsed.data;
    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    // Assigned teacher can update announcement/description directly;
    // Schedule timing changes require Admin approval via /api/courses/[id]/schedule-request
    if (d.announcement !== undefined) patch.announcement = d.announcement || null;
    if (d.description !== undefined) patch.description = d.description || null;

    if (
      !isAdmin &&
      (d.dailyAutoStartEnabled !== undefined ||
        d.dailyStartTime !== undefined ||
        d.durationMinutes !== undefined ||
        d.activeDays !== undefined)
    ) {
      return NextResponse.json(
        {
          error:
            "Schedule timing changes require Admin approval. Please submit a Schedule Change Request.",
        },
        { status: 403 }
      );
    }

    if (isAdmin) {
      if (d.dailyAutoStartEnabled !== undefined)
        patch.daily_auto_start_enabled = d.dailyAutoStartEnabled;
      if (d.dailyStartTime !== undefined) patch.daily_start_time = normalizeDailyTime(d.dailyStartTime);
      if (d.durationMinutes !== undefined) patch.duration_minutes = d.durationMinutes;
      if (d.activeDays !== undefined) patch.active_days = d.activeDays;
      if (d.title !== undefined) patch.title = d.title;
      if (d.subject !== undefined) patch.subject = d.subject;
      if (d.teacherId !== undefined) patch.teacher_id = d.teacherId || null;
      if (d.maxStudents !== undefined) patch.max_students = d.maxStudents;
      if (d.fee !== undefined) patch.fee = d.fee;
      if (d.bannerImageUrl !== undefined) {
        patch.banner_image_url = d.bannerImageUrl?.trim() || null;
      }
      if (d.startDate !== undefined) {
        patch.start_date = parseCourseDate(d.startDate);
      }
      if (d.registrationStartDate !== undefined) {
        patch.registration_start_date = parseCourseDate(d.registrationStartDate);
      }
      if (d.registrationEndDate !== undefined) {
        patch.registration_end_date = parseCourseDate(d.registrationEndDate);
      }
      if (d.status !== undefined) patch.status = d.status;
      if (d.visibleToStudents !== undefined)
        patch.visible_to_students = d.visibleToStudents;
    }

    // Retry gracefully if optional columns (banner_image_url, dates, fee) haven't been migrated in Supabase yet
    const skippedCols: string[] = [];
    const OPTIONAL_COLS = [
      "banner_image_url",
      "start_date",
      "registration_start_date",
      "registration_end_date",
      "fee",
    ];
    let updated: Record<string, unknown> | null = null;
    let updErr: { message?: string } | null = null;

    for (let attempt = 0; attempt <= OPTIONAL_COLS.length; attempt++) {
      const res = await sb
        .from("courses")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();
      updated = res.data as Record<string, unknown> | null;
      updErr = res.error;
      if (!updErr) break;

      const msg = updErr.message ?? "";
      const missingCol = OPTIONAL_COLS.find(
        (col) => col in patch && msg.includes(col)
      );
      if (!missingCol) break;
      delete patch[missingCol];
      skippedCols.push(missingCol);
    }

    if (updErr || !updated) throw new Error(updErr?.message ?? "Failed to update course.");

    // When admin changes course teacher, optionally sync all active/scheduled sessions of this course!
    if (
      isAdmin &&
      d.teacherId !== undefined &&
      d.teacherId &&
      d.syncTeacherToActiveClasses
    ) {
      await sb
        .from("live_classes")
        .update({ teacher_id: d.teacherId, updated_at: new Date().toISOString() })
        .eq("course_id", id)
        .in("status", ["SCHEDULED", "LIVE"]);
    }

    await syncDailyCourseClasses(sb);

    return jsonNoStore({
      course: mapCourse(updated),
      warning:
        skippedCols.length > 0
          ? `Course saved, but please run the latest SQL migration for column(s): ${skippedCols.join(", ")}.`
          : undefined,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update course." },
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
    const { error: delErr } = await sb.from("courses").delete().eq("id", id);
    if (delErr) throw new Error(delErr.message);
    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete course." },
      { status: 500 }
    );
  }
}
