import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireTeacher } from "@/lib/auth-guards";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data: cls } = await sb
      .from("live_classes")
      .select("id, title, room_code, teacher_id, course_id, started_at, ended_at, scheduled_at, duration_minutes")
      .eq("id", id)
      .maybeSingle();

    if (!cls) {
      return NextResponse.json({ error: "Live class not found." }, { status: 404 });
    }
    if (session.role !== "admin" && cls.teacher_id !== session.userId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const courseId = cls.course_id ? String(cls.course_id) : null;
    // Fetch attendance & enrolled roster in PARALLEL (cuts 1 full DB round-trip!)
    const [{ data: attRows }, enrRes] = await Promise.all([
      sb
        .from("live_class_attendance")
        .select("user_id, joined_at, last_seen_at, left_at")
        .eq("class_id", id),
      courseId
        ? sb
            .from("course_enrollments")
            .select("user_id, enrollment_no, status")
            .eq("course_id", courseId)
            .eq("status", "APPROVED")
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ]);

    const enrolledMap = new Map<string, { enrollmentNo: string }>();
    for (const e of enrRes.data ?? []) {
      enrolledMap.set(String(e.user_id), {
        enrollmentNo: String(e.enrollment_no ?? ""),
      });
    }

    const allUserIds = Array.from(
      new Set([
        ...(attRows ?? []).map((r) => String(r.user_id)),
        ...Array.from(enrolledMap.keys()),
      ])
    );

    const profileMap = new Map<string, { name: string; college?: string; role: string }>();
    if (allUserIds.length > 0) {
      const { data: profiles } = await sb
        .from("profiles")
        .select("id, name, college, role")
        .in("id", allUserIds);
      for (const p of profiles ?? []) {
        profileMap.set(String(p.id), {
          name: String(p.name ?? "Student"),
          college: p.college ? String(p.college) : undefined,
          role: String(p.role ?? "student"),
        });
      }
    }

    const presentIds = new Set<string>();
    const present: Array<{
      userId: string;
      name: string;
      college?: string;
      joinedAt: string;
      minutesAttended: number;
    }> = [];

    for (const r of attRows ?? []) {
      const uid = String(r.user_id);
      const p = profileMap.get(uid);
      if (p?.role === "teacher" || p?.role === "admin") continue;
      presentIds.add(uid);
      const joinMs = new Date(String(r.joined_at)).getTime();
      const endMs = new Date(String(r.left_at ?? r.last_seen_at ?? r.joined_at)).getTime();
      const mins =
        !Number.isNaN(joinMs) && !Number.isNaN(endMs)
          ? Math.max(1, Math.round((endMs - joinMs) / 60_000))
          : 1;
      present.push({
        userId: uid,
        name: p?.name ?? "Student",
        college: p?.college,
        joinedAt: String(r.joined_at),
        minutesAttended: mins,
      });
    }

    const absent: Array<{
      userId: string;
      name: string;
      college?: string;
      enrollmentNo?: string;
    }> = [];

    for (const [uid, meta] of enrolledMap.entries()) {
      if (presentIds.has(uid)) continue;
      const p = profileMap.get(uid);
      absent.push({
        userId: uid,
        name: p?.name ?? "Student",
        college: p?.college,
        enrollmentNo: meta.enrollmentNo,
      });
    }

    const startedMs = cls.started_at ? new Date(String(cls.started_at)).getTime() : NaN;
    const endedMs = cls.ended_at ? new Date(String(cls.ended_at)).getTime() : Date.now();
    const durationMinutes =
      !Number.isNaN(startedMs) && !Number.isNaN(endedMs) && endedMs >= startedMs
        ? Math.max(1, Math.round((endedMs - startedMs) / 60_000))
        : Number(cls.duration_minutes ?? 60);

    return jsonNoStore({
      summary: {
        classTitle: String(cls.title ?? "Live Class"),
        roomCode: String(cls.room_code ?? ""),
        durationMinutes,
        totalEnrolled: enrolledMap.size,
        present: present.sort((a, b) => a.name.localeCompare(b.name)),
        absent: absent.sort((a, b) => a.name.localeCompare(b.name)),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load session summary." },
      { status: 500 }
    );
  }
}
