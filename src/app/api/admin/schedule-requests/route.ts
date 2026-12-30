import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();
    const { data: rows, error: qErr } = await sb
      .from("course_schedule_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (qErr) {
      if (qErr.code === "42P01" || (qErr.message ?? "").includes("course_schedule_requests")) {
        return jsonNoStore({ tableReady: false, requests: [] });
      }
      throw new Error(qErr.message);
    }

    const list = (rows ?? []) as Record<string, unknown>[];
    const courseIds = Array.from(new Set(list.map((r) => String(r.course_id)).filter(Boolean)));
    const teacherIds = Array.from(new Set(list.map((r) => String(r.teacher_id)).filter(Boolean)));

    const [cRes, tRes] = await Promise.all([
      courseIds.length > 0
        ? sb
            .from("courses")
            .select(
              "id, code, title, daily_auto_start_enabled, daily_start_time, duration_minutes, active_days, start_date"
            )
            .in("id", courseIds)
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      teacherIds.length > 0
        ? sb.from("profiles").select("id, name").in("id", teacherIds)
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ]);

    const cMap = new Map<string, Record<string, unknown>>();
    for (const c of (cRes.data ?? []) as Record<string, unknown>[]) cMap.set(String(c.id), c);
    const tMap = new Map<string, string>();
    for (const t of (tRes.data ?? []) as Record<string, unknown>[]) {
      tMap.set(String(t.id), String(t.name ?? "Teacher"));
    }

    const enriched = list.map((r) => {
      const c = cMap.get(String(r.course_id));
      return {
        id: String(r.id),
        courseId: String(r.course_id),
        courseCode: c ? String(c.code ?? "") : "",
        courseTitle: c ? String(c.title ?? "Course") : "Course",
        currentDailyAutoStart: c ? Boolean(c.daily_auto_start_enabled) : false,
        currentStartTime: c ? String(c.daily_start_time ?? "19:00") : "19:00",
        currentDurationMinutes: c ? Number(c.duration_minutes ?? 60) : 60,
        currentActiveDays: c && Array.isArray(c.active_days) ? (c.active_days as number[]) : [],
        currentStartDate: c?.start_date ? String(c.start_date) : null,
        teacherId: String(r.teacher_id),
        teacherName: tMap.get(String(r.teacher_id)) ?? "Teacher",
        requestedDailyAutoStart: Boolean(r.requested_daily_auto_start),
        requestedStartTime: String(r.requested_start_time ?? "19:00"),
        requestedDurationMinutes: Number(r.requested_duration_minutes ?? 60),
        requestedActiveDays: Array.isArray(r.requested_active_days)
          ? (r.requested_active_days as number[])
          : [],
        requestedStartDate: r.requested_start_date ? String(r.requested_start_date) : null,
        reason: r.reason ? String(r.reason) : null,
        status: String(r.status ?? "PENDING") as "PENDING" | "APPROVED" | "REJECTED",
        adminNote: r.admin_note ? String(r.admin_note) : null,
        createdAt: String(r.created_at),
      };
    });

    return jsonNoStore({ tableReady: true, requests: enriched });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load schedule requests." },
      { status: 500 }
    );
  }
}
