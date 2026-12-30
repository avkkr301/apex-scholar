import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  generateRoomCode,
  isMissingLiveClassesTable,
  mapLiveClass,
  syncDailyCourseClasses,
} from "@/lib/live-classes";
import { getCourseLaunchWindow, getSessionJoinWindow } from "@/lib/live-class-format";
import { jsonNoStore, requireAuth, requireTeacher } from "@/lib/auth-guards";

const createClassSchema = z.object({
  title: z.string().trim().min(3, "Class title must be at least 3 characters.").max(140),
  subject: z.string().trim().min(2).max(80).default("General Studies"),
  description: z.string().trim().optional().default(""),
  courseId: z.string().uuid().optional().nullable(),
  teacherId: z.string().uuid().optional(),
  scheduledAt: z.string().optional(),
  durationMinutes: z.coerce.number().int().min(10).max(360).default(60),
  maxStudents: z.coerce.number().int().min(2).max(200).default(50),
  startImmediately: z.boolean().optional().default(false),
});

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();

    // Auto-start any courses whose daily IST schedule has arrived
    await syncDailyCourseClasses(sb);

    let query = sb
      .from("live_classes")
      .select("*")
      .order("status", { ascending: true })
      .order("scheduled_at", { ascending: false })
      .limit(100);

    if (session.role === "teacher") {
      query = query.eq("teacher_id", session.userId);
    } else if (session.role === "student") {
      query = query.in("status", ["LIVE", "SCHEDULED"]);
    }

    const { data, error: fetchErr } = await query;
    if (isMissingLiveClassesTable(fetchErr)) {
      return jsonNoStore({ tableReady: false, classes: [] });
    }
    if (fetchErr) throw new Error(fetchErr.message);

    const rows = (data ?? []) as Record<string, unknown>[];
    const teacherIds = Array.from(
      new Set(rows.map((r) => String(r.teacher_id)).filter(Boolean))
    );

    const teacherMap = new Map<
      string,
      { name: string; subjectSpecialty?: string; qualification?: string }
    >();
    if (teacherIds.length > 0) {
      const { data: tRows } = await sb
        .from("profiles")
        .select("id, name, subject_specialty, qualification")
        .in("id", teacherIds);
      for (const t of tRows ?? []) {
        teacherMap.set(String(t.id), {
          name: String(t.name ?? "Faculty"),
          subjectSpecialty: t.subject_specialty ? String(t.subject_specialty) : undefined,
          qualification: t.qualification ? String(t.qualification) : undefined,
        });
      }
    }

    const courseIds = Array.from(
      new Set(rows.map((r) => (r.course_id ? String(r.course_id) : "")).filter(Boolean))
    );
    const courseMap = new Map<
      string,
      { title: string; code: string; announcement?: string | null }
    >();
    if (courseIds.length > 0) {
      const { data: cRows } = await sb
        .from("courses")
        .select("id, title, code, announcement")
        .in("id", courseIds);
      for (const c of cRows ?? []) {
        courseMap.set(String(c.id), {
          title: String(c.title ?? "Course"),
          code: String(c.code ?? ""),
          announcement: c.announcement ? String(c.announcement) : null,
        });
      }
    }

    // Sort LIVE first, then SCHEDULED ascending, then ENDED descending
    const mapped = rows.map((r) => mapLiveClass(r, teacherMap, courseMap));
    const rank = { LIVE: 0, SCHEDULED: 1, ENDED: 2 } as const;
    mapped.sort((a, b) => {
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime();
    });

    return jsonNoStore({ tableReady: true, classes: mapped });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load live classes." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = createClassSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid class details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const teacherId =
    session.role === "admin" && d.teacherId ? d.teacherId : session.userId;

  // Parse bare datetime-local values as IST (+05:30)
  const rawSched = d.scheduledAt?.trim();
  const schedWithTz = rawSched
    ? /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(rawSched)
      ? `${rawSched.length === 16 ? `${rawSched}:00` : rawSched}+05:30`
      : rawSched
    : "";
  const scheduledDate = schedWithTz ? new Date(schedWithTz) : new Date();
  const safeScheduledIso = Number.isNaN(scheduledDate.getTime())
    ? new Date().toISOString()
    : scheduledDate.toISOString();

  try {
    const sb = getSupabaseAdmin();

    // Ensure non-admin teachers can only attach live classes to their own assigned courses
    // AND enforce the 30-min pre-class launch window when going LIVE immediately
    if (session.role !== "admin" && d.courseId) {
      const { data: crs } = await sb
        .from("courses")
        .select("id, teacher_id, start_date, daily_auto_start_enabled, daily_start_time, duration_minutes, active_days")
        .eq("id", d.courseId)
        .maybeSingle();
      if (!crs || crs.teacher_id !== session.userId) {
        return NextResponse.json(
          { error: "You can only launch live classes for courses assigned to you." },
          { status: 403 }
        );
      }
      if (d.startImmediately) {
        const win = getCourseLaunchWindow({
          startDate: crs.start_date ? String(crs.start_date) : null,
          dailyAutoStartEnabled: Boolean(crs.daily_auto_start_enabled),
          dailyStartTime: crs.daily_start_time ? String(crs.daily_start_time) : null,
          durationMinutes: Number(crs.duration_minutes ?? 60),
          activeDays: Array.isArray(crs.active_days) ? (crs.active_days as number[]) : [],
          activeLiveClassStatus: null,
        });
        if (!win.canLaunch) {
          return NextResponse.json({ error: win.reason }, { status: 403 });
        }
      }
    } else if (session.role !== "admin" && d.startImmediately) {
      if (!rawSched) {
        return NextResponse.json(
          {
            error:
              "Please choose a scheduled date & time. Teachers can only go LIVE within 30 minutes before the set start time.",
          },
          { status: 403 }
        );
      }
      const win = getSessionJoinWindow(safeScheduledIso, "SCHEDULED", Date.now(), d.durationMinutes);
      if (!win.canLaunch) {
        return NextResponse.json({ error: win.reason }, { status: 403 });
      }
    }
    const insertPayload: Record<string, unknown> = {
      title: d.title,
      subject: d.subject,
      description: d.description || null,
      room_code: generateRoomCode(),
      course_id: d.courseId || null,
      teacher_id: teacherId,
      scheduled_at: safeScheduledIso,
      duration_minutes: d.durationMinutes,
      max_students: d.maxStudents,
      status: d.startImmediately ? "LIVE" : "SCHEDULED",
      started_at: d.startImmediately ? new Date().toISOString() : null,
      created_by: session.userId,
    };

    let { data, error: insErr } = await sb
      .from("live_classes")
      .insert(insertPayload)
      .select("*")
      .single();

    if (insErr && insErr.message?.includes("course_id")) {
      delete insertPayload.course_id;
      const retry = await sb
        .from("live_classes")
        .insert(insertPayload)
        .select("*")
        .single();
      data = retry.data;
      insErr = retry.error;
    }

    if (isMissingLiveClassesTable(insErr)) {
      return NextResponse.json(
        { error: "Please run the Live Classes SQL migration first." },
        { status: 503 }
      );
    }
    if (insErr || !data) throw new Error(insErr?.message ?? "Failed to create class.");

    return jsonNoStore(
      { liveClass: mapLiveClass(data as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create class." },
      { status: 500 }
    );
  }
}
