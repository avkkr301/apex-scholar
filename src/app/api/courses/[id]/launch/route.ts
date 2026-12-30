import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  generateRoomCode,
  getIstClock,
  isMissingCoursesTable,
  mapLiveClass,
} from "@/lib/live-classes";
import { getCourseLaunchWindow } from "@/lib/live-class-format";
import { jsonNoStore, requireTeacher } from "@/lib/auth-guards";

/**
 * 1-click Course Live Class Launcher for Teacher or Admin.
 * Reuses today's LIVE session if one is already running, otherwise creates & starts a new LIVE class.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id: courseId } = await context.params;
  const body = await req.json().catch(() => ({}));
  const customTitle =
    typeof body?.title === "string" && body.title.trim().length >= 3
      ? body.title.trim().slice(0, 140)
      : null;

  try {
    const sb = getSupabaseAdmin();
    // Run course fetch & active LIVE check in PARALLEL (cuts 1 full DB round-trip!)
    const [{ data: course, error: cErr }, { data: liveNow }] = await Promise.all([
      sb
        .from("courses")
        .select("id, title, subject, description, announcement, teacher_id, start_date, daily_auto_start_enabled, daily_start_time, duration_minutes, active_days, max_students")
        .eq("id", courseId)
        .maybeSingle(),
      sb
        .from("live_classes")
        .select("*")
        .eq("course_id", courseId)
        .eq("status", "LIVE")
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (isMissingCoursesTable(cErr)) {
      return NextResponse.json({ error: "Courses table not initialized." }, { status: 503 });
    }
    if (!course) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }

    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json(
        { error: "Only the assigned teacher or admin can launch this course class." },
        { status: 403 }
      );
    }

    if (liveNow) {
      return jsonNoStore({
        reused: true,
        liveClass: mapLiveClass(liveNow as Record<string, unknown>),
      });
    }

    // Strictly enforce 30-minute pre-class launch window for teachers (saves WebRTC resources)
    if (session.role !== "admin") {
      const win = getCourseLaunchWindow({
        startDate: course.start_date ? String(course.start_date) : null,
        dailyAutoStartEnabled: Boolean(course.daily_auto_start_enabled),
        dailyStartTime: course.daily_start_time ? String(course.daily_start_time) : null,
        durationMinutes: Number(course.duration_minutes ?? 60),
        activeDays: Array.isArray(course.active_days) ? (course.active_days as number[]) : [],
        activeLiveClassStatus: null,
      });
      if (!win.canLaunch) {
        return NextResponse.json(
          { error: win.reason, opensAtMs: win.opensAtMs, opensAtLabel: win.opensAtLabel },
          { status: 403 }
        );
      }
    }

    const { dateKey } = getIstClock();
    const nowIso = new Date().toISOString();
    const teacherId = course.teacher_id ? String(course.teacher_id) : session.userId;

    const { data: created, error: insErr } = await sb
      .from("live_classes")
      .insert({
        title: customTitle ?? `${String(course.title)} — Live Class`,
        subject: String(course.subject ?? "General Studies"),
        description: course.announcement
          ? String(course.announcement)
          : course.description
            ? String(course.description)
            : null,
        room_code: generateRoomCode(),
        course_id: courseId,
        session_date: dateKey,
        auto_started: false,
        manually_ended: false,
        teacher_id: teacherId,
        scheduled_at: nowIso,
        duration_minutes: Number(course.duration_minutes ?? 60),
        max_students: Number(course.max_students ?? 50),
        status: "LIVE",
        started_at: nowIso,
        created_by: session.userId,
      })
      .select("*")
      .single();

    if (insErr || !created) throw new Error(insErr?.message ?? "Failed to launch class.");

    return jsonNoStore(
      {
        reused: false,
        liveClass: mapLiveClass(created as Record<string, unknown>),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to launch course class." },
      { status: 500 }
    );
  }
}
