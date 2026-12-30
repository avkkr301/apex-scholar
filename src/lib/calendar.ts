function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function escapeIcsText(raw: string): string {
  return raw.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export function buildGoogleCalendarUrl(params: {
  title: string;
  details: string;
  startIso?: string | null;
  durationMinutes?: number;
  dailyStartTime?: string; // HH:MM IST
}): string {
  const duration = Math.max(15, params.durationMinutes ?? 60);
  let start = params.startIso ? new Date(params.startIso) : new Date(Date.now() + 86_400_000);
  if (Number.isNaN(start.getTime())) start = new Date(Date.now() + 86_400_000);

  if (params.dailyStartTime && /^\d{1,2}:\d{2}/.test(params.dailyStartTime)) {
    const [h, m] = params.dailyStartTime.split(":").map(Number);
    const istDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(start);
    const parsed = new Date(
      `${istDate}T${String(h ?? 19).padStart(2, "0")}:${String(m ?? 0).padStart(2, "0")}:00+05:30`
    );
    if (!Number.isNaN(parsed.getTime())) start = parsed;
  }

  const end = new Date(start.getTime() + duration * 60_000);
  const url = new URL("https://calendar.google.com/calendar/render");
  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", params.title);
  url.searchParams.set("details", params.details);
  url.searchParams.set("dates", `${toIcsUtc(start)}/${toIcsUtc(end)}`);
  if (params.dailyStartTime) {
    url.searchParams.set("recur", "RRULE:FREQ=DAILY;COUNT=30");
  }
  return url.toString();
}

export function downloadCourseIcs(params: {
  code: string;
  title: string;
  details: string;
  startIso?: string | null;
  durationMinutes?: number;
  dailyStartTime?: string;
}): void {
  if (typeof window === "undefined") return;
  const duration = Math.max(15, params.durationMinutes ?? 60);
  let start = params.startIso ? new Date(params.startIso) : new Date(Date.now() + 86_400_000);
  if (Number.isNaN(start.getTime())) start = new Date(Date.now() + 86_400_000);
  const end = new Date(start.getTime() + duration * 60_000);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Apex Scholar Arena//Live Classes//EN",
    "BEGIN:VEVENT",
    `UID:${params.code}-${Date.now()}@apex-scholar`,
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    ...(params.dailyStartTime ? ["RRULE:FREQ=DAILY;COUNT=30"] : []),
    `SUMMARY:${escapeIcsText(params.title)}`,
    `DESCRIPTION:${escapeIcsText(params.details)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = `${params.code || "course"}-schedule.ics`;
  a.click();
  URL.revokeObjectURL(href);
}
