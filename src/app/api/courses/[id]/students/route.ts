import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isMissingEnrollmentsTable } from "@/lib/live-classes";
import { jsonNoStore, requireTeacher } from "@/lib/auth-guards";

/** Read-only approved student roster for the assigned Teacher or Admin (no payment info exposed). */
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
      .select("id, teacher_id, title")
      .eq("id", courseId)
      .maybeSingle();

    if (!course) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }
    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { data: enrolls, error: eErr } = await sb
      .from("course_enrollments")
      .select("id, enrollment_no, user_id, reviewed_at, created_at")
      .eq("course_id", courseId)
      .eq("status", "APPROVED")
      .order("created_at", { ascending: false });

    if (isMissingEnrollmentsTable(eErr)) {
      return jsonNoStore({ students: [] });
    }
    if (eErr) throw new Error(eErr.message);

    const userIds = Array.from(new Set((enrolls ?? []).map((e) => String(e.user_id))));
    const profileMap = new Map<
      string,
      { name: string; college: string; course: string; branch: string }
    >();
    if (userIds.length > 0) {
      const { data: pRows } = await sb
        .from("profiles")
        .select("id, name, college, course, branch")
        .in("id", userIds);
      for (const p of pRows ?? []) {
        profileMap.set(String(p.id), {
          name: String(p.name ?? "Student"),
          college: String(p.college ?? ""),
          course: String(p.course ?? ""),
          branch: String(p.branch ?? ""),
        });
      }
    }

    const students = (enrolls ?? []).map((e) => {
      const p = profileMap.get(String(e.user_id));
      return {
        id: String(e.id),
        enrollmentNo: String(e.enrollment_no ?? ""),
        name: p?.name ?? "Student",
        college: p?.college ?? "",
        degree: [p?.course, p?.branch].filter(Boolean).join(" • "),
        enrolledAt: String(e.reviewed_at ?? e.created_at ?? new Date().toISOString()),
      };
    });

    return jsonNoStore({ students });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load roster." },
      { status: 500 }
    );
  }
}
