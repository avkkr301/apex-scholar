import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireTeacher } from "@/lib/auth-guards";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id: courseId } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data: course } = await sb
      .from("courses")
      .select("id, title, code, teacher_id")
      .eq("id", courseId)
      .maybeSingle();

    if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const [{ data: sessions }, { data: enrRows }] = await Promise.all([
      sb
        .from("live_classes")
        .select("id, title, scheduled_at, status, duration_minutes")
        .eq("course_id", courseId)
        .in("status", ["LIVE", "ENDED"])
        .order("scheduled_at", { ascending: true })
        .limit(30),
      sb
        .from("course_enrollments")
        .select("user_id, enrollment_no, status")
        .eq("course_id", courseId)
        .eq("status", "APPROVED"),
    ]);

    const classIds = (sessions ?? []).map((s) => String(s.id));
    const userIds = (enrRows ?? []).map((e) => String(e.user_id));

    const [attRes, profRes] = await Promise.all([
      classIds.length > 0
        ? sb
            .from("live_class_attendance")
            .select("class_id, user_id, joined_at, last_seen_at, left_at")
            .in("class_id", classIds)
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      userIds.length > 0
        ? sb.from("profiles").select("id, name, college").in("id", userIds)
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ]);

    const profileMap = new Map<string, { name: string; college?: string }>();
    for (const p of (profRes.data ?? []) as Record<string, unknown>[]) {
      profileMap.set(String(p.id), {
        name: String(p.name ?? "Student"),
        college: p.college ? String(p.college) : undefined,
      });
    }

    // classId:userId -> minutes attended
    const attMap = new Map<string, number>();
    for (const a of (attRes.data ?? []) as Record<string, unknown>[]) {
      const joinMs = new Date(String(a.joined_at)).getTime();
      const endMs = new Date(String(a.left_at ?? a.last_seen_at ?? a.joined_at)).getTime();
      const mins =
        !Number.isNaN(joinMs) && !Number.isNaN(endMs)
          ? Math.max(1, Math.round((endMs - joinMs) / 60_000))
          : 1;
      attMap.set(`${String(a.class_id)}:${String(a.user_id)}`, mins);
    }

    const sessionList = (sessions ?? []).map((s) => ({
      id: String(s.id),
      title: String(s.title ?? "Live Class"),
      date: new Date(String(s.scheduled_at)).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kolkata",
      }),
    }));

    const students = (enrRows ?? []).map((e) => {
      const uid = String(e.user_id);
      const p = profileMap.get(uid);
      const record: Record<string, number | null> = {};
      let presentCount = 0;
      for (const s of sessionList) {
        const mins = attMap.get(`${s.id}:${uid}`) ?? null;
        record[s.id] = mins;
        if (mins !== null) presentCount += 1;
      }
      const percent =
        sessionList.length > 0 ? Math.round((presentCount / sessionList.length) * 100) : 100;
      return {
        userId: uid,
        enrollmentNo: String(e.enrollment_no ?? ""),
        name: p?.name ?? "Student",
        college: p?.college ?? "",
        presentCount,
        totalSessions: sessionList.length,
        percent,
        atRisk: sessionList.length > 0 && percent < 60,
        record,
      };
    });

    students.sort((a, b) => a.percent - b.percent || a.name.localeCompare(b.name));

    return jsonNoStore({
      courseTitle: String(course.title ?? ""),
      courseCode: String(course.code ?? ""),
      sessions: sessionList,
      students,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load attendance matrix." },
      { status: 500 }
    );
  }
}
