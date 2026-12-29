import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  generateCourseCode,
  isMissingCoursesTable,
  mapCourse,
  mapCourseAnnouncement,
  syncDailyCourseClasses,
} from "@/lib/live-classes";
import { mapCourseEnrollment } from "@/lib/course-enrollments";
import { jsonNoStore, requireAdmin, requireAuth } from "@/lib/auth-guards";
import type { CourseAnnouncement, CourseEnrollment, LiveClassStatus } from "@/lib/types";

function parseCourseDate(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  const withTz =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)
      ? `${trimmed.length === 16 ? `${trimmed}:00` : trimmed}+05:30`
      : trimmed;
  const d = new Date(withTz);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const createCourseSchema = z.object({
  title: z.string().trim().min(3, "Course title is required.").max(140),
  code: z.string().trim().max(24).optional().default(""),
  subject: z.string().trim().min(2).max(80).default("General Studies"),
  description: z.string().trim().max(2000).optional().default(""),
  announcement: z.string().trim().max(2000).optional().default(""),
  teacherId: z.string().uuid().optional().nullable(),
  dailyAutoStartEnabled: z.boolean().optional().default(false),
  dailyStartTime: z
    .string()
    .regex(/^\d{1,2}:\d{2}(:\d{2})?$/, "Use HH:MM (24-hour IST) format.")
    .optional()
    .default("19:00"),
  durationMinutes: z.coerce.number().int().min(10).max(360).optional().default(60),
  activeDays: z
    .array(z.number().int().min(0).max(6))
    .min(1)
    .max(7)
    .optional()
    .default([1, 2, 3, 4, 5, 6]),
  maxStudents: z.coerce.number().int().min(2).max(200).optional().default(50),
  fee: z.coerce.number().min(0).max(500000).optional().default(0),
  bannerImageUrl: z.string().trim().max(1500).optional().nullable(),
  startDate: z.string().optional().nullable(),
  registrationStartDate: z.string().optional().nullable(),
  registrationEndDate: z.string().optional().nullable(),
  status: z
    .enum(["UPCOMING", "ACTIVE", "COMPLETED", "ARCHIVED"])
    .optional()
    .default("ACTIVE"),
  visibleToStudents: z.boolean().optional().default(true),
});

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();

    // Auto-start any courses whose daily IST schedule has arrived
    await syncDailyCourseClasses(sb);

    let query = sb.from("courses").select("*").order("created_at", { ascending: false });
    if (session.role === "teacher") {
      query = query.eq("teacher_id", session.userId);
    } else if (session.role === "student") {
      query = query
        .eq("visible_to_students", true)
        .in("status", ["ACTIVE", "UPCOMING"]);
    }

    const { data, error: fetchErr } = await query;
    if (isMissingCoursesTable(fetchErr)) {
      return jsonNoStore({ tableReady: false, courses: [] });
    }
    if (fetchErr) throw new Error(fetchErr.message);

    const rows = (data ?? []) as Record<string, unknown>[];
    const teacherIds = Array.from(
      new Set(rows.map((r) => (r.teacher_id ? String(r.teacher_id) : "")).filter(Boolean))
    );
    const courseIds = rows.map((r) => String(r.id));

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

    // Load recent announcements per course
    const annMap = new Map<string, CourseAnnouncement[]>();
    if (courseIds.length > 0) {
      const { data: annRows } = await sb
        .from("course_announcements")
        .select("*")
        .in("course_id", courseIds)
        .order("pinned", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(200);
      for (const a of annRows ?? []) {
        const mapped = mapCourseAnnouncement(a as Record<string, unknown>);
        const list = annMap.get(mapped.courseId) ?? [];
        if (list.length < 10) list.push(mapped);
        annMap.set(mapped.courseId, list);
      }
    }

    // Find current LIVE / SCHEDULED session per course
    const activeMap = new Map<string, { id: string; status: LiveClassStatus }>();
    if (courseIds.length > 0) {
      const { data: clsRows } = await sb
        .from("live_classes")
        .select("id, course_id, status, scheduled_at")
        .in("course_id", courseIds)
        .in("status", ["LIVE", "SCHEDULED"])
        .order("status", { ascending: true })
        .order("scheduled_at", { ascending: false });
      for (const c of clsRows ?? []) {
        const cid = c.course_id ? String(c.course_id) : "";
        if (!cid) continue;
        const st = c.status as LiveClassStatus;
        const prev = activeMap.get(cid);
        if (!prev || (st === "LIVE" && prev.status !== "LIVE")) {
          activeMap.set(cid, { id: String(c.id), status: st });
        }
      }
    }

    // Load enrollment counts (admin/teacher only) + caller's own enrollment row cleanly
    const countMap = new Map<string, number>();
    const myEnrollMap = new Map<string, CourseEnrollment>();
    if (courseIds.length > 0) {
      if (session.role === "admin" || session.role === "teacher") {
        const { data: cntRows, error: cntErr } = await sb
          .from("course_enrollments")
          .select("course_id, status")
          .in("course_id", courseIds)
          .eq("status", "APPROVED");
        if (!cntErr && cntRows) {
          for (const r of cntRows) {
            const cid = String(r.course_id);
            countMap.set(cid, (countMap.get(cid) ?? 0) + 1);
          }
        }
      }

      const { data: myRows, error: myErr } = await sb
        .from("course_enrollments")
        .select("*")
        .in("course_id", courseIds)
        .eq("user_id", session.userId);
      if (!myErr && myRows) {
        for (const r of myRows as Record<string, unknown>[]) {
          myEnrollMap.set(String(r.course_id), mapCourseEnrollment(r));
        }
      }
    }

    const courses = rows.map((r) => {
      const mapped = mapCourse(r, teacherMap, annMap, activeMap);
      return {
        ...mapped,
        ...(session.role === "admin" || session.role === "teacher"
          ? { enrollmentCount: countMap.get(mapped.id) ?? 0 }
          : {}),
        myEnrollment: myEnrollMap.get(mapped.id) ?? null,
      };
    });
    return jsonNoStore({ tableReady: true, courses });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load courses." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = createCourseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid course details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const code = d.code.trim().toUpperCase() || generateCourseCode(d.title);

  try {
    const sb = getSupabaseAdmin();
    const payload: Record<string, unknown> = {
      code,
      title: d.title,
      subject: d.subject,
      description: d.description || null,
      announcement: d.announcement || null,
      teacher_id: d.teacherId || null,
      daily_auto_start_enabled: d.dailyAutoStartEnabled,
      daily_start_time: d.dailyStartTime.slice(0, 5),
      duration_minutes: d.durationMinutes,
      active_days: d.activeDays,
      max_students: d.maxStudents,
      fee: d.fee ?? 0,
      banner_image_url: d.bannerImageUrl?.trim() || null,
      start_date: parseCourseDate(d.startDate),
      registration_start_date: parseCourseDate(d.registrationStartDate),
      registration_end_date: parseCourseDate(d.registrationEndDate),
      status: d.status,
      visible_to_students: d.visibleToStudents,
      created_by: session.userId,
    };

    const skippedCols: string[] = [];
    const OPTIONAL_COLS = [
      "banner_image_url",
      "start_date",
      "registration_start_date",
      "registration_end_date",
      "fee",
    ];
    let data: Record<string, unknown> | null = null;
    let insErr: { code?: string; message?: string } | null = null;

    for (let attempt = 0; attempt <= OPTIONAL_COLS.length; attempt++) {
      const res = await sb.from("courses").insert(payload).select("*").single();
      data = res.data as Record<string, unknown> | null;
      insErr = res.error;
      if (!insErr) break;
      if (isMissingCoursesTable(insErr)) break;
      const msg = insErr.message ?? "";
      const missingCol = OPTIONAL_COLS.find((col) => col in payload && msg.includes(col));
      if (!missingCol) break;
      delete payload[missingCol];
      skippedCols.push(missingCol);
    }

    if (isMissingCoursesTable(insErr)) {
      return NextResponse.json(
        { error: "Please run the Courses & Announcements SQL migration first." },
        { status: 503 }
      );
    }
    if (insErr || !data) throw new Error(insErr?.message ?? "Failed to create course.");

    // Immediately trigger auto-start check if schedule is already in today's window
    await syncDailyCourseClasses(sb);

    return jsonNoStore(
      {
        course: mapCourse(data),
        warning:
          skippedCols.length > 0
            ? `Course saved, but please run the SQL migration for column(s): ${skippedCols.join(", ")}.`
            : undefined,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create course." },
      { status: 500 }
    );
  }
}
