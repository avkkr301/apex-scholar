import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAuth } from "@/lib/auth-guards";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id: courseId } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const [{ data: course }, { data: enrollment }, { data: profile }] = await Promise.all([
      sb
        .from("courses")
        .select("id, code, title, subject, teacher_id, start_date, status, fee")
        .eq("id", courseId)
        .maybeSingle(),
      sb
        .from("course_enrollments")
        .select("enrollment_no, status, reviewed_at, created_at")
        .eq("course_id", courseId)
        .eq("user_id", session.userId)
        .maybeSingle(),
      sb
        .from("profiles")
        .select("name, college")
        .eq("id", session.userId)
        .maybeSingle(),
    ]);

    if (!course) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }
    if (session.role === "student" && enrollment?.status !== "APPROVED") {
      return NextResponse.json(
        { error: "Course certificate is available to approved enrolled students only." },
        { status: 403 }
      );
    }

    let teacherName = "Faculty";
    if (course.teacher_id) {
      const { data: tRow } = await sb
        .from("profiles")
        .select("name")
        .eq("id", course.teacher_id)
        .maybeSingle();
      if (tRow?.name) teacherName = String(tRow.name);
    }

    // Calculate live class attendance % for this course
    const { data: classRows } = await sb
      .from("live_classes")
      .select("id")
      .eq("course_id", courseId)
      .in("status", ["LIVE", "ENDED"]);
    const classIds = (classRows ?? []).map((c) => String(c.id));
    let attendedCount = 0;
    if (classIds.length > 0) {
      const { count } = await sb
        .from("live_class_attendance")
        .select("id", { count: "exact", head: true })
        .in("class_id", classIds)
        .eq("user_id", session.userId);
      attendedCount = Number(count ?? 0);
    }
    const totalSessions = classIds.length;
    const attendancePercent =
      totalSessions > 0 ? Math.min(100, Math.round((attendedCount / totalSessions) * 100)) : 100;

    return jsonNoStore({
      certificate: {
        certId: `CERT-${String(course.code ?? "CRS")}-${String(
          enrollment?.enrollment_no ?? session.userId.slice(0, 6)
        ).replace(/[^A-Z0-9-]/gi, "")}`,
        studentName: String(profile?.name ?? session.name ?? "Student"),
        college: profile?.college ? String(profile.college) : "",
        courseTitle: String(course.title ?? ""),
        courseCode: String(course.code ?? ""),
        subject: String(course.subject ?? ""),
        teacherName,
        courseStatus: String(course.status ?? "ACTIVE"),
        enrollmentNo: String(enrollment?.enrollment_no ?? "FACULTY"),
        attendedCount,
        totalSessions,
        attendancePercent,
        issuedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load certificate." },
      { status: 500 }
    );
  }
}
