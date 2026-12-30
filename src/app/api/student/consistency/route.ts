import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAuth } from "@/lib/auth-guards";

function getIstMonthInfo(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? now.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? now.getUTCMonth() + 1); // 1..12
  const todayDay = Number(parts.find((p) => p.type === "day")?.value ?? now.getUTCDate());

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // Monday=0 .. Sunday=6
  const firstJsDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const leadingBlanks = (firstJsDay + 6) % 7;

  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 15)));

  const pad = (n: number) => String(n).padStart(2, "0");
  const startKey = `${year}-${pad(month)}-01`;
  const endKey = `${year}-${pad(month)}-${pad(daysInMonth)}`;

  return { year, month, todayDay, daysInMonth, leadingBlanks, monthLabel, startKey, endKey };
}

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  const info = getIstMonthInfo();
  const pad = (n: number) => String(n).padStart(2, "0");
  const map = new Map<string, { day: number; quiz: number; classes: number }>();

  for (let d = 1; d <= info.daysInMonth; d++) {
    const key = `${info.year}-${pad(info.month)}-${pad(d)}`;
    map.set(key, { day: d, quiz: 0, classes: 0 });
  }

  try {
    const sb = getSupabaseAdmin();
    const [{ data: quizRows }, { data: classRows }] = await Promise.all([
      sb
        .from("daily_quiz_attempts")
        .select("quiz_date")
        .eq("user_id", session.userId)
        .gte("quiz_date", info.startKey)
        .lte("quiz_date", info.endKey),
      sb
        .from("live_class_attendance")
        .select("joined_at")
        .eq("user_id", session.userId)
        .gte("joined_at", `${info.startKey}T00:00:00+05:30`)
        .lte("joined_at", `${info.endKey}T23:59:59+05:30`),
    ]);

    for (const q of quizRows ?? []) {
      const k = String(q.quiz_date ?? "").slice(0, 10);
      const cur = map.get(k);
      if (cur) cur.quiz += 1;
    }
    for (const c of classRows ?? []) {
      const dt = new Date(String(c.joined_at ?? ""));
      if (Number.isNaN(dt.getTime())) continue;
      // Convert UTC timestamp to IST date key
      const k = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(dt);
      const cur = map.get(k);
      if (cur) cur.classes += 1;
    }
  } catch {
    // Gracefully return empty month if optional tables aren't initialized yet
  }

  const entries = Array.from(map.entries()).map(([date, val]) => ({
    date,
    day: val.day,
    quiz: val.quiz,
    classes: val.classes,
    total: val.quiz + val.classes,
  }));

  let activeDays = 0;
  let totalQuizzes = 0;
  let totalClasses = 0;
  for (const e of entries) {
    if (e.total > 0) activeDays += 1;
    totalQuizzes += e.quiz;
    totalClasses += e.classes;
  }

  // Current streak within the current month up to today
  let currentStreak = 0;
  for (let i = Math.min(info.todayDay - 1, entries.length - 1); i >= 0; i--) {
    if (entries[i]!.total > 0) currentStreak += 1;
    else if (i < info.todayDay - 1) break;
  }

  return jsonNoStore({
    monthLabel: info.monthLabel,
    leadingBlanks: info.leadingBlanks,
    todayDay: info.todayDay,
    daysInMonth: info.daysInMonth,
    entries,
    activeDays,
    totalQuizzes,
    totalClasses,
    currentStreak,
  });
}
