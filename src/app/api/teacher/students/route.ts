import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isMissingEnrollmentsTable } from "@/lib/live-classes";
import { jsonNoStore, requireTeacher } from "@/lib/auth-guards";

export interface TeacherStudentRow {
  id: string;
  enrollmentNo: string;
  userId: string;
  name: string;
  college: string;
  degree: string;
  city: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  enrolledAt: string;
  sessionsAttended: number;
}

/**
 * Returns ALL approved students enrolled across ALL courses assigned to the logged-in teacher
 * (or all courses for admin), plus live-class attendance counts. Never exposes payment/UTR data.
 */
export async function GET() {
  const { session, error } = await requireTeacher();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();

    // 1) Find courses assigned to this teacher (or all for admin)
    let cQuery = sb.from("courses").select("id, code, title, teacher_id");
    if (session.role !== "admin") {
      cQuery = cQuery.eq("teacher_id", session.userId);
    }
    const { data: courses, error: cErr } = await cQuery;
    if (cErr) {
      return jsonNoStore({ students: [], totalUniqueStudents: 0 });
    }
    const courseList = courses ?? [];
    if (courseList.length === 0) {
      return jsonNoStore({ students: [], totalUniqueStudents: 0 });
    }

    const courseMap = new Map<string, { code: string; title: string }>();
    const courseIds: string[] = [];
    for (const c of courseList) {
      const cid = String(c.id);
      courseIds.push(cid);
      courseMap.set(cid, {
        code: String(c.code ?? ""),
        title: String(c.title ?? "Course"),
      });
    }

    // 2) Fetch all APPROVED enrollments across these courses
    const { data: enrolls, error: eErr } = await sb
      .from("course_enrollments")
      .select("id, enrollment_no, course_id, user_id, reviewed_at, created_at")
      .in("course_id", courseIds)
      .eq("status", "APPROVED")
      .order("created_at", { ascending: false });

    if (isMissingEnrollmentsTable(eErr)) {
      return jsonNoStore({ students: [], totalUniqueStudents: 0 });
    }
    if (eErr) throw new Error(eErr.message);

    const enrollList = enrolls ?? [];
    const userIds = Array.from(new Set(enrollList.map((e) => String(e.user_id))));

    // 3) Fetch student academic profiles (strictly no sensitive payment fields)
    const profileMap = new Map<
      string,
      { name: string; college: string; degree: string; city: string }
    >();
    if (userIds.length > 0) {
      const { data: pRows } = await sb
        .from("profiles")
        .select("id, name, college, course, branch, city")
        .in("id", userIds);
      for (const p of pRows ?? []) {
        profileMap.set(String(p.id), {
          name: String(p.name ?? "Student"),
          college: String(p.college ?? ""),
          degree: [p.course, p.branch].filter(Boolean).join(" • "),
          city: String(p.city ?? ""),
        });
      }
    }

    // 4) Count attendance per (course_id, user_id)
    const attendCounts = new Map<string, number>();
    const { data: classRows } = await sb
      .from("live_classes")
      .select("id, course_id")
      .in("course_id", courseIds);
    const classToCourse = new Map<string, string>();
    const classIds: string[] = [];
    for (const cls of classRows ?? []) {
      const clid = String(cls.id);
      classIds.push(clid);
      if (cls.course_id) classToCourse.set(clid, String(cls.course_id));
    }
    if (classIds.length > 0) {
      const { data: attRows } = await sb
        .from("live_class_attendance")
        .select("class_id, user_id")
        .in("class_id", classIds);
      for (const a of attRows ?? []) {
        const cid = classToCourse.get(String(a.class_id));
        if (!cid) continue;
        const key = `${cid}:${String(a.user_id)}`;
        attendCounts.set(key, (attendCounts.get(key) ?? 0) + 1);
      }
    }

    const students: TeacherStudentRow[] = enrollList.map((e) => {
      const uid = String(e.user_id);
      const cid = String(e.course_id);
      const p = profileMap.get(uid);
      const c = courseMap.get(cid);
      return {
        id: String(e.id),
        enrollmentNo: String(e.enrollment_no ?? ""),
        userId: uid,
        name: p?.name ?? "Student",
        college: p?.college ?? "",
        degree: p?.degree ?? "",
        city: p?.city ?? "",
        courseId: cid,
        courseCode: c?.code ?? "",
        courseTitle: c?.title ?? "Course",
        enrolledAt: String(e.reviewed_at ?? e.created_at ?? new Date().toISOString()),
        sessionsAttended: attendCounts.get(`${cid}:${uid}`) ?? 0,
      };
    });

    return jsonNoStore({
      students,
      totalUniqueStudents: userIds.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load enrolled students." },
      { status: 500 }
    );
  }
}
