import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isMissingEnrollmentsTable } from "@/lib/live-classes";
import { mapCourseEnrollment } from "@/lib/course-enrollments";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";
import type { CourseEnrollment } from "@/lib/types";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();
    const { data: rows, error: fErr } = await sb
      .from("course_enrollments")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300);

    if (isMissingEnrollmentsTable(fErr)) {
      return jsonNoStore({ tableReady: false, enrollments: [], utrCounts: {} });
    }
    if (fErr) throw new Error(fErr.message);

    const list = (rows ?? []) as Record<string, unknown>[];
    const userIds = Array.from(new Set(list.map((r) => String(r.user_id))));
    const courseIds = Array.from(new Set(list.map((r) => String(r.course_id))));

    const userMap = new Map<
      string,
      { name: string; email: string; mobile: string; college: string }
    >();
    if (userIds.length > 0) {
      const { data: pRows } = await sb
        .from("profiles")
        .select("id, name, email, mobile, college")
        .in("id", userIds);
      for (const p of pRows ?? []) {
        userMap.set(String(p.id), {
          name: String(p.name ?? "Student"),
          email: String(p.email ?? ""),
          mobile: String(p.mobile ?? ""),
          college: String(p.college ?? ""),
        });
      }
    }

    const courseMap = new Map<string, { title: string; code: string }>();
    if (courseIds.length > 0) {
      const { data: cRows } = await sb
        .from("courses")
        .select("id, title, code")
        .in("id", courseIds);
      for (const c of cRows ?? []) {
        courseMap.set(String(c.id), {
          title: String(c.title ?? "Course"),
          code: String(c.code ?? ""),
        });
      }
    }

    // Cross-table duplicate UTR count (exams + top-ups + course enrollments!)
    const utrCounts: Record<string, number> = {};
    const addUtr = (raw?: unknown) => {
      const u = typeof raw === "string" ? raw.trim().toUpperCase() : "";
      if (!u || u.length < 4 || u.startsWith("WALLET-") || u.startsWith("FREE-")) return;
      utrCounts[u] = (utrCounts[u] ?? 0) + 1;
    };
    list.forEach((r) => addUtr(r.utr_number));

    const [{ data: regUtrs }, { data: topupUtrs }] = await Promise.all([
      sb.from("registrations").select("utr_number").not("utr_number", "is", null),
      sb.from("wallet_topup_requests").select("utr_number").not("utr_number", "is", null),
    ]);
    (regUtrs ?? []).forEach((r) => addUtr(r.utr_number));
    (topupUtrs ?? []).forEach((r) => addUtr(r.utr_number));

    const enrollments: CourseEnrollment[] = list.map((r) => {
      const base = mapCourseEnrollment(r);
      const u = userMap.get(base.userId);
      const c = courseMap.get(base.courseId);
      return {
        ...base,
        studentName: u?.name ?? "Student",
        studentEmail: u?.email,
        studentMobile: u?.mobile,
        studentCollege: u?.college,
        courseTitle: c?.title ?? "Course",
        courseCode: c?.code ?? "",
      };
    });

    return jsonNoStore({ tableReady: true, enrollments, utrCounts });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load enrollments." },
      { status: 500 }
    );
  }
}
