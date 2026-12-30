export const DAY_SHORT_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Teachers & students may enter/launch a live classroom starting 30 minutes before scheduled start. */
export const PRE_CLASS_OPEN_MINUTES = 30;
const PRE_CLASS_OPEN_MS = PRE_CLASS_OPEN_MINUTES * 60_000;

export function formatTime12h(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return hhmm;
  const h = Number(m[1]);
  const min = m[2];
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${min} ${period}`;
}

export function formatIstShortDateTime(ms: number): string {
  return (
    new Date(ms).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }) + " IST"
  );
}

function getIstParts(ms: number) {
  const dtf = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  });
  const map: Record<string, string> = {};
  for (const p of dtf.formatToParts(new Date(ms))) {
    map[p.type] = p.value;
  }
  const dayNames: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const hour = Number(map.hour ?? 0) % 24;
  const minute = Number(map.minute ?? 0);
  return {
    dateKey: `${map.year}-${map.month}-${map.day}`,
    dayOfWeek: dayNames[map.weekday ?? "Sun"] ?? 0,
    minutesOfDay: hour * 60 + minute,
  };
}

function parseHhmmToMinutes(hhmm?: string | null): number {
  const m = /^(\d{1,2}):(\d{2})/.exec((hhmm ?? "19:00").trim());
  if (!m) return 19 * 60;
  return Math.min(23, Math.max(0, Number(m[1]))) * 60 + Math.min(59, Math.max(0, Number(m[2])));
}

function buildIstTimestamp(dateKey: string, minutesOfDay: number): number {
  const h = Math.floor(minutesOfDay / 60);
  const min = minutesOfDay % 60;
  return new Date(
    `${dateKey}T${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}:00+05:30`
  ).getTime();
}

export interface LaunchWindowResult {
  canLaunch: boolean;
  reason: string;
  opensAtMs: number | null;
  opensAtLabel: string | null;
}

/**
 * Checks whether a course live class can be launched/joined right now.
 * Strictly allows launching ONLY:
 *   1. On or after `course.startDate` (IST date), AND
 *   2. On an active day (for auto-start batches, or selected activeDays), AND
 *   3. Inside `[setTime - 30 min, setTime + durationMinutes)` IST for that day —
 *      NOT more than 30 minutes early and NOT after the class slot ends.
 * (Already LIVE sessions stay open anytime.)
 */
export function getCourseLaunchWindow(
  course: {
    startDate?: string | null;
    dailyAutoStartEnabled?: boolean;
    dailyStartTime?: string | null;
    durationMinutes?: number;
    activeDays?: number[];
    activeLiveClassStatus?: string | null;
  },
  nowMs: number = Date.now()
): LaunchWindowResult {
  if (course.activeLiveClassStatus === "LIVE") {
    return { canLaunch: true, reason: "Class is currently live.", opensAtMs: null, opensAtLabel: null };
  }

  const duration = Math.max(10, Number(course.durationMinutes ?? 60));
  const startDateMs = course.startDate ? new Date(course.startDate).getTime() : NaN;
  const hasStartDate = Number.isFinite(startDateMs);
  const nowIst = getIstParts(nowMs);
  const startIst = hasStartDate ? getIstParts(startDateMs) : null;

  // Determine the set daily IST time (HH:MM) — prefer explicit dailyStartTime, else startDate's IST time
  const hasExplicitDailyTime = Boolean(
    course.dailyStartTime && /^\d{1,2}:\d{2}/.test(course.dailyStartTime.trim())
  );
  const startMins = hasExplicitDailyTime
    ? parseHhmmToMinutes(course.dailyStartTime)
    : startIst
      ? startIst.minutesOfDay
      : 19 * 60;

  // Manual launch batch with NO daily time & NO start date
  if (!course.dailyAutoStartEnabled && !hasStartDate && !hasExplicitDailyTime) {
    return { canLaunch: true, reason: "Ready to launch.", opensAtMs: null, opensAtLabel: null };
  }

  const activeDays =
    Array.isArray(course.activeDays) && course.activeDays.length > 0
      ? course.activeDays
      : course.dailyAutoStartEnabled
        ? [1, 2, 3, 4, 5, 6]
        : [0, 1, 2, 3, 4, 5, 6];

  // Anchor search at max(today IST, course.startDate IST)
  const searchStartMs =
    startIst && startIst.dateKey > nowIst.dateKey ? startDateMs : nowMs;

  for (let offset = 0; offset < 14; offset++) {
    const dayProbeMs = searchStartMs + offset * 86_400_000;
    const dayIst = getIstParts(dayProbeMs);
    if (startIst && dayIst.dateKey < startIst.dateKey) continue;
    if (!activeDays.includes(dayIst.dayOfWeek)) continue;

    const classStartMs = buildIstTimestamp(dayIst.dateKey, startMins);
    const windowOpenMs = classStartMs - PRE_CLASS_OPEN_MS; // Exactly 30 min before set time
    const windowCloseMs = classStartMs + duration * 60_000; // Closes when scheduled class ends

    if (nowMs >= windowOpenMs && nowMs < windowCloseMs) {
      return {
        canLaunch: true,
        reason: "Within allowed launch window (30 min before start until class end).",
        opensAtMs: windowOpenMs,
        opensAtLabel: null,
      };
    }
    if (nowMs < windowOpenMs) {
      const label = formatIstShortDateTime(windowOpenMs);
      return {
        canLaunch: false,
        reason: `Locked — opens 30 min before set time (${label}).`,
        opensAtMs: windowOpenMs,
        opensAtLabel: label,
      };
    }
  }

  return {
    canLaunch: false,
    reason: "Outside today's class window (opens 30 min before set time).",
    opensAtMs: null,
    opensAtLabel: null,
  };
}

/**
 * Checks whether a scheduled live_class room can be entered/started right now.
 * Allows entry/start anytime while LIVE, or strictly from 30 min before `scheduledAt`
 * until `scheduledAt + durationMinutes`.
 */
export function getSessionJoinWindow(
  scheduledAtIso: string,
  status: string,
  nowMs: number = Date.now(),
  durationMinutes: number = 60
): LaunchWindowResult {
  if (status === "LIVE") {
    return { canLaunch: true, reason: "Session is live now.", opensAtMs: null, opensAtLabel: null };
  }
  if (status === "ENDED") {
    return { canLaunch: false, reason: "This live class has already ended.", opensAtMs: null, opensAtLabel: null };
  }
  const schedMs = new Date(scheduledAtIso).getTime();
  if (!Number.isFinite(schedMs)) {
    return { canLaunch: false, reason: "Set a valid scheduled date & time first.", opensAtMs: null, opensAtLabel: null };
  }
  const opensAtMs = schedMs - PRE_CLASS_OPEN_MS;
  const closesAtMs = schedMs + Math.max(10, Number(durationMinutes) || 60) * 60_000;
  if (nowMs < opensAtMs) {
    const label = formatIstShortDateTime(opensAtMs);
    return {
      canLaunch: false,
      reason: `Room opens strictly 30 min before start (${label}).`,
      opensAtMs,
      opensAtLabel: label,
    };
  }
  if (nowMs >= closesAtMs) {
    return {
      canLaunch: false,
      reason: "This scheduled session window has passed.",
      opensAtMs: null,
      opensAtLabel: null,
    };
  }
  return { canLaunch: true, reason: "Within 30-min launch window.", opensAtMs, opensAtLabel: null };
}
