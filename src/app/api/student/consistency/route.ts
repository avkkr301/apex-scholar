import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAuth } from "@/lib/auth-guards";

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  const days = 84; // 12 weeks
  const today = new Date();
  const map = new Map<string, { quiz: number; classes: number }>();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    map.set(key, { quiz: 0, classes: 0 });
  }

  const sinceIso = Array.from(map.keys())[0]!;

  try {
    const sb = getSupabaseAdmin();
    const [{ data: quizRows }, { data: classRows }] = await Promise.all([
      sb
        .from("daily_quiz_attempts")
        .select("quiz_date")
        .eq("user_id", session.userId)
        .gte("quiz_date", sinceIso),
      sb
        .from("live_class_attendance")
        .select("joined_at")
        .eq("user_id", session.userId)
        .gte("joined_at", `${sinceIso}T00:00:00Z`),
    ]);

    for (const q of quizRows ?? []) {
      const k = String(q.quiz_date ?? "").slice(0, 10);
      const cur = map.get(k);
      if (cur) cur.quiz += 1;
    }
    for (const c of classRows ?? []) {
      const k = String(c.joined_at ?? "").slice(0, 10);
      const cur = map.get(k);
      if (cur) cur.classes += 1;
    }
  } catch {
    // Gracefully return empty calendar if optional tables aren't initialized yet
  }

  const entries = Array.from(map.entries()).map(([date, val]) => ({
    date,
    quiz: val.quiz,
    classes: val.classes,
    total: val.quiz + val.classes,
  }));

  let activeDays = 0;
  let currentStreak = 0;
  for (const e of entries) {
    if (e.total > 0) activeDays += 1;
  }
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i]!.total > 0) currentStreak += 1;
    else if (i < entries.length - 1) break;
  }

  return jsonNoStore({ entries, activeDays, currentStreak });
}
