import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Course,
  CourseAnnouncement,
  CourseStatus,
  LiveClass,
  LiveClassStatus,
  UserRole,
} from "./types";

export function generateRoomCode(): string {
  const raw = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `CLS-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function generateCourseCode(title: string): string {
  const prefix = title
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 4) || "CRS";
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}-${suffix}`;
}

export function generateEnrollmentNo(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CRS-${year}-${suffix}`;
}

export function isMissingEnrollmentsTable(
  err: { code?: string; message?: string } | null
): boolean {
  if (!err) return false;
  const msg = err.message ?? "";
  return (
    err.code === "42P01" ||
    msg.includes("course_enrollments") ||
    msg.includes("Could not find the table")
  );
}

export function isMissingLiveClassesTable(
  err: { code?: string; message?: string } | null
): boolean {
  if (!err) return false;
  const msg = err.message ?? "";
  return (
    err.code === "42P01" ||
    msg.includes("live_classes") ||
    msg.includes("live_class_attendance") ||
    msg.includes("Could not find the table")
  );
}

export function isMissingCoursesTable(
  err: { code?: string; message?: string } | null
): boolean {
  if (!err) return false;
  const msg = err.message ?? "";
  return (
    err.code === "42P01" ||
    msg.includes("courses") ||
    msg.includes("course_announcements") ||
    msg.includes("Could not find the table")
  );
}

export function mapCourseAnnouncement(row: Record<string, unknown>): CourseAnnouncement {
  const rawRole = String(row.author_role ?? "teacher");
  const authorRole: UserRole =
    rawRole === "admin" ? "admin" : rawRole === "teacher" ? "teacher" : "student";
  return {
    id: String(row.id),
    courseId: String(row.course_id),
    authorId: row.author_id ? String(row.author_id) : null,
    authorName: String(row.author_name ?? "Faculty"),
    authorRole,
    title: String(row.title ?? ""),
    message: String(row.message ?? ""),
    pinned: Boolean(row.pinned),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapCourse(
  row: Record<string, unknown>,
  teacherMap?: Map<
    string,
    { name: string; subjectSpecialty?: string; qualification?: string }
  >,
  announcementsMap?: Map<string, CourseAnnouncement[]>,
  activeClassMap?: Map<string, { id: string; status: LiveClassStatus }>
): Course {
  const id = String(row.id);
  const teacherId = row.teacher_id ? String(row.teacher_id) : null;
  const teacher = teacherId ? teacherMap?.get(teacherId) : undefined;
  const rawStatus = String(row.status ?? "ACTIVE");
  const status: CourseStatus =
    rawStatus === "UPCOMING" || rawStatus === "COMPLETED" || rawStatus === "ARCHIVED"
      ? rawStatus
      : "ACTIVE";
  const activeCls = activeClassMap?.get(id);

  return {
    id,
    code: String(row.code ?? ""),
    title: String(row.title ?? "Untitled Course"),
    subject: String(row.subject ?? "General Studies"),
    description: row.description ? String(row.description) : null,
    announcement: row.announcement ? String(row.announcement) : null,
    teacherId,
    teacherName: teacher?.name ?? undefined,
    teacherSubject: teacher?.subjectSpecialty,
    teacherQualification: teacher?.qualification,
    dailyAutoStartEnabled: Boolean(row.daily_auto_start_enabled),
    dailyStartTime: String(row.daily_start_time ?? "19:00").slice(0, 5),
    durationMinutes: Number(row.duration_minutes ?? 60),
    activeDays: Array.isArray(row.active_days)
      ? row.active_days.map((d) => Number(d)).filter((n) => n >= 0 && n <= 6)
      : [1, 2, 3, 4, 5, 6],
    maxStudents: Number(row.max_students ?? 50),
    fee: Number(row.fee ?? 0),
    bannerImageUrl: row.banner_image_url ? String(row.banner_image_url) : null,
    startDate: row.start_date ? String(row.start_date) : null,
    registrationStartDate: row.registration_start_date
      ? String(row.registration_start_date)
      : null,
    registrationEndDate: row.registration_end_date
      ? String(row.registration_end_date)
      : null,
    status,
    visibleToStudents: row.visible_to_students !== false,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
    announcements: announcementsMap?.get(id) ?? [],
    activeLiveClassId: activeCls?.id ?? null,
    activeLiveClassStatus: activeCls?.status ?? null,
  };
}

export function mapLiveClass(
  row: Record<string, unknown>,
  teacherMap?: Map<
    string,
    { name: string; subjectSpecialty?: string; qualification?: string }
  >,
  courseMap?: Map<
    string,
    { title: string; code: string; announcement?: string | null }
  >
): LiveClass {
  const teacherId = String(row.teacher_id ?? "");
  const teacher = teacherMap?.get(teacherId);
  const courseId = row.course_id ? String(row.course_id) : null;
  const course = courseId ? courseMap?.get(courseId) : undefined;
  const rawStatus = String(row.status ?? "SCHEDULED");
  const status: LiveClassStatus =
    rawStatus === "LIVE" || rawStatus === "ENDED" ? rawStatus : "SCHEDULED";

  return {
    id: String(row.id),
    title: String(row.title ?? "Untitled Class"),
    subject: String(row.subject ?? "General Studies"),
    description: row.description ? String(row.description) : null,
    roomCode: String(row.room_code ?? ""),
    courseId,
    courseTitle: course?.title,
    courseCode: course?.code,
    courseAnnouncement: course?.announcement ?? null,
    sessionDate: row.session_date ? String(row.session_date) : null,
    autoStarted: Boolean(row.auto_started),
    manuallyEnded: Boolean(row.manually_ended),
    teacherId,
    teacherName: teacher?.name ?? (row.teacher_name ? String(row.teacher_name) : "Faculty"),
    teacherSubject: teacher?.subjectSpecialty,
    teacherQualification: teacher?.qualification,
    scheduledAt: String(row.scheduled_at ?? new Date().toISOString()),
    durationMinutes: Number(row.duration_minutes ?? 60),
    status,
    maxStudents: Number(row.max_students ?? 50),
    isLocked: Boolean(row.is_locked),
    startedAt: row.started_at ? String(row.started_at) : null,
    endedAt: row.ended_at ? String(row.ended_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

/** Returns current IST date key (YYYY-MM-DD), weekday (0=Sun..6=Sat), and minutes since midnight. */
export function getIstClock(now = new Date()): {
  dateKey: string;
  dayOfWeek: number;
  minutesSinceMidnight: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "short",
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const dateKey = `${get("year")}-${get("month")}-${get("day")}`;
  const rawHour = Number(get("hour"));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get("minute"));
  const wdMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    dateKey,
    dayOfWeek: wdMap[get("weekday")] ?? now.getDay(),
    minutesSinceMidnight: hour * 60 + minute,
  };
}

export function formatTime12h(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return hhmm;
  const h = Number(m[1]);
  const min = m[2];
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${min} ${period}`;
}

export const DAY_SHORT_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/**
 * Idempotent daily auto-start & auto-end engine for course-based live classes.
 * Runs safely on every /api/courses, /api/live-classes, and /api/cron/auto-start-classes call!
 * - If a course is ACTIVE, daily_auto_start_enabled = true, today matches active_days,
 *   and current IST time is inside [daily_start_time, daily_start_time + duration_minutes):
 *   automatically creates today's LIVE session (assigned to course's current teacher_id).
 * - Respects manually_ended = true: if teacher clicks "End / Stop Class" anytime,
 *   it will NOT auto-restart again today!
 * - Also marks auto_started classes ENDED once their daily window passes.
 */
let _lastSyncAt = 0;
let _syncInFlight: Promise<{ started: number; ended: number }> | null = null;
const SYNC_COOLDOWN_MS = 60_000; // At most once per minute per warm server instance

export async function syncDailyCourseClasses(
  sb: SupabaseClient,
  opts?: { force?: boolean }
): Promise<{
  started: number;
  ended: number;
}> {
  const now = Date.now();
  if (!opts?.force && _lastSyncAt > 0 && now - _lastSyncAt < SYNC_COOLDOWN_MS) {
    return { started: 0, ended: 0 };
  }
  if (_syncInFlight && !opts?.force) {
    return _syncInFlight;
  }

  const run = async () => {
    let started = 0;
    let ended = 0;

    try {
      const { data: courses, error: cErr } = await sb
        .from("courses")
        .select("id, title, subject, description, announcement, teacher_id, active_days, daily_start_time, start_date, duration_minutes, max_students, created_by")
        .eq("status", "ACTIVE")
        .eq("daily_auto_start_enabled", true);

      if (cErr || !courses || courses.length === 0) return { started, ended };

      const { dateKey, dayOfWeek, minutesSinceMidnight } = getIstClock();
      const nowIso = new Date().toISOString();

      // Batch fetch today's auto-started sessions in ONE query instead of N+1!
      const courseIds = courses.map((c) => String(c.id));
      const { data: existingRows } = await sb
        .from("live_classes")
        .select("id, course_id, status, manually_ended")
        .in("course_id", courseIds)
        .eq("session_date", dateKey)
        .eq("auto_started", true);

      const existingByCourse = new Map<string, { id: string; status: string; manually_ended: boolean }>();
      for (const r of existingRows ?? []) {
        if (r.course_id) {
          existingByCourse.set(String(r.course_id), {
            id: String(r.id),
            status: String(r.status),
            manually_ended: Boolean(r.manually_ended),
          });
        }
      }

      const ops: Promise<void>[] = [];
      for (const c of courses) {
        const courseId = String(c.id);
        const teacherId = c.teacher_id ? String(c.teacher_id) : null;
        if (!teacherId) continue;

        // Never auto-start a course before its scheduled start_date (IST)
        if (c.start_date) {
          const startDateObj = new Date(String(c.start_date));
          if (!Number.isNaN(startDateObj.getTime())) {
            const startDateKey = getIstClock(startDateObj).dateKey;
            if (dateKey < startDateKey) continue;
          }
        }

        const activeDays: number[] = Array.isArray(c.active_days)
          ? c.active_days.map((d: unknown) => Number(d))
          : [1, 2, 3, 4, 5, 6];
        if (!activeDays.includes(dayOfWeek)) continue;

        const timeStr = String(c.daily_start_time ?? "19:00");
        const tm = /^(\d{1,2}):(\d{2})/.exec(timeStr);
        if (!tm) continue;
        const startMins = Number(tm[1]) * 60 + Number(tm[2]);
        const duration = Math.max(10, Math.min(360, Number(c.duration_minutes ?? 60)));
        const endMins = startMins + duration;
        const existingToday = existingByCourse.get(courseId);

        if (minutesSinceMidnight >= startMins && minutesSinceMidnight < endMins) {
          if (!existingToday) {
            const scheduledAtIso = new Date(`${dateKey}T${String(tm[1]).padStart(2, "0")}:${tm[2]}:00+05:30`).toISOString();
            ops.push(
              Promise.resolve(
                sb.from("live_classes").insert({
                  title: `${String(c.title)} — Live Class (${dateKey})`,
                  subject: String(c.subject ?? "General Studies"),
                  description: c.announcement ? String(c.announcement) : c.description ? String(c.description) : null,
                  room_code: generateRoomCode(),
                  course_id: courseId,
                  session_date: dateKey,
                  auto_started: true,
                  manually_ended: false,
                  teacher_id: teacherId,
                  scheduled_at: scheduledAtIso,
                  duration_minutes: duration,
                  max_students: Number(c.max_students ?? 50),
                  status: "LIVE",
                  started_at: nowIso,
                  created_by: c.created_by ?? null,
                })
              ).then(({ error: insErr }) => {
                if (!insErr) started += 1;
              })
            );
          }
        } else if (
          minutesSinceMidnight >= endMins &&
          existingToday &&
          existingToday.status === "LIVE"
        ) {
          ops.push(
            Promise.resolve(
              sb
                .from("live_classes")
                .update({ status: "ENDED", ended_at: nowIso, updated_at: nowIso })
                .eq("id", existingToday.id)
            ).then(({ error: updErr }) => {
              if (!updErr) ended += 1;
            })
          );
        }
      }
      if (ops.length > 0) await Promise.all(ops);
    } catch {
      // Graceful no-op if schema isn't migrated yet
    } finally {
      _lastSyncAt = Date.now();
      _syncInFlight = null;
    }

    return { started, ended };
  };

  _syncInFlight = run();
  return _syncInFlight;
}
