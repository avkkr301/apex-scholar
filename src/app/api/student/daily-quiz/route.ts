import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getIstDateKey } from "@/lib/daily-quiz";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";

export interface DailyQuizSectionStat {
  correct: number;
  wrong: number;
  skipped: number;
  total: number;
}

export interface DailyQuizAttemptRow {
  id: string;
  quizDate: string;
  score: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracy: number;
  timeSeconds: number;
  sectionStats: Record<string, DailyQuizSectionStat>;
  createdAt: string;
}

export interface StudentDailyQuizReport {
  tableReady: boolean;
  totalAttempts: number;
  daysAttempted: number;
  currentStreak: number;
  bestStreak: number;
  bestScore: number;
  avgScore: number;
  avgAccuracy: number;
  totalQuestionsPracticed: number;
  avgTimeSeconds: number;
  sectionSummary: Record<string, DailyQuizSectionStat>;
  attempts: DailyQuizAttemptRow[];
}

const sectionStatSchema = z.object({
  correct: z.number().int().min(0).max(100),
  wrong: z.number().int().min(0).max(100),
  skipped: z.number().int().min(0).max(100),
  total: z.number().int().min(0).max(100),
});

const postSchema = z.object({
  quizDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  score: z.number().int().min(0).max(50),
  totalQuestions: z.number().int().min(1).max(100).default(50),
  correctCount: z.number().int().min(0).max(100),
  wrongCount: z.number().int().min(0).max(100),
  skippedCount: z.number().int().min(0).max(100),
  timeSeconds: z.number().int().min(1).max(7200),
  sectionStats: z.record(z.string(), sectionStatSchema).default({}),
});

function isMissingTable(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = err.message ?? "";
  return (
    err.code === "42P01" ||
    msg.includes("daily_quiz_attempts") ||
    msg.includes("Could not find the table")
  );
}

function getPrevDateKey(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function computeStreaks(uniqueDatesAsc: string[], todayIst: string) {
  if (uniqueDatesAsc.length === 0) return { currentStreak: 0, bestStreak: 0 };
  let best = 1;
  let run = 1;
  for (let i = 1; i < uniqueDatesAsc.length; i++) {
    if (getPrevDateKey(uniqueDatesAsc[i]) === uniqueDatesAsc[i - 1]) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }
  const latest = uniqueDatesAsc[uniqueDatesAsc.length - 1];
  const yesterday = getPrevDateKey(todayIst);
  const currentStreak = latest === todayIst || latest === yesterday ? run : 0;
  return { currentStreak, bestStreak: best };
}

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();
    const { data, error: fetchErr } = await sb
      .from("daily_quiz_attempts")
      .select("*")
      .eq("user_id", session.userId)
      .order("quiz_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(90);

    if (isMissingTable(fetchErr)) {
      const empty: StudentDailyQuizReport = {
        tableReady: false,
        totalAttempts: 0,
        daysAttempted: 0,
        currentStreak: 0,
        bestStreak: 0,
        bestScore: 0,
        avgScore: 0,
        avgAccuracy: 0,
        totalQuestionsPracticed: 0,
        avgTimeSeconds: 0,
        sectionSummary: {},
        attempts: [],
      };
      return jsonNoStore(empty);
    }
    if (fetchErr) throw new Error(fetchErr.message);

    const attempts: DailyQuizAttemptRow[] = (data ?? []).map((r) => ({
      id: String(r.id),
      quizDate: String(r.quiz_date ?? ""),
      score: Number(r.score ?? 0),
      totalQuestions: Number(r.total_questions ?? 50),
      correctCount: Number(r.correct_count ?? 0),
      wrongCount: Number(r.wrong_count ?? 0),
      skippedCount: Number(r.skipped_count ?? 0),
      accuracy: Number(r.accuracy ?? 0),
      timeSeconds: Number(r.time_seconds ?? 0),
      sectionStats:
        r.section_stats && typeof r.section_stats === "object"
          ? (r.section_stats as Record<string, DailyQuizSectionStat>)
          : {},
      createdAt: String(r.created_at ?? new Date().toISOString()),
    }));

    const uniqueDatesAsc = Array.from(new Set(attempts.map((a) => a.quizDate))).sort();
    const { currentStreak, bestStreak } = computeStreaks(uniqueDatesAsc, getIstDateKey());

    const totalAttempts = attempts.length;
    const bestScore = totalAttempts > 0 ? Math.max(...attempts.map((a) => a.score)) : 0;
    const avgScore =
      totalAttempts > 0
        ? Number((attempts.reduce((s, a) => s + a.score, 0) / totalAttempts).toFixed(1))
        : 0;
    const avgAccuracy =
      totalAttempts > 0
        ? Number((attempts.reduce((s, a) => s + a.accuracy, 0) / totalAttempts).toFixed(1))
        : 0;
    const totalQuestionsPracticed = attempts.reduce((s, a) => s + a.totalQuestions, 0);
    const avgTimeSeconds =
      totalAttempts > 0
        ? Math.round(attempts.reduce((s, a) => s + a.timeSeconds, 0) / totalAttempts)
        : 0;

    const sectionSummary: Record<string, DailyQuizSectionStat> = {};
    for (const a of attempts) {
      for (const [sec, stat] of Object.entries(a.sectionStats)) {
        const cur = sectionSummary[sec] ?? { correct: 0, wrong: 0, skipped: 0, total: 0 };
        cur.correct += Number(stat?.correct ?? 0);
        cur.wrong += Number(stat?.wrong ?? 0);
        cur.skipped += Number(stat?.skipped ?? 0);
        cur.total += Number(stat?.total ?? 0);
        sectionSummary[sec] = cur;
      }
    }

    const report: StudentDailyQuizReport = {
      tableReady: true,
      totalAttempts,
      daysAttempted: uniqueDatesAsc.length,
      currentStreak,
      bestStreak,
      bestScore,
      avgScore,
      avgAccuracy,
      totalQuestionsPracticed,
      avgTimeSeconds,
      sectionSummary,
      attempts,
    };

    return jsonNoStore(report);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load daily quiz report." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid attempt payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const attempted = d.correctCount + d.wrongCount;
  const accuracy =
    attempted > 0 ? Number(((d.correctCount / attempted) * 100).toFixed(2)) : 0;
  const quizDate = d.quizDate ?? getIstDateKey();

  try {
    const sb = getSupabaseAdmin();
    const { data, error: insErr } = await sb
      .from("daily_quiz_attempts")
      .insert({
        user_id: session.userId,
        quiz_date: quizDate,
        score: d.score,
        total_questions: d.totalQuestions,
        correct_count: d.correctCount,
        wrong_count: d.wrongCount,
        skipped_count: d.skippedCount,
        accuracy,
        time_seconds: d.timeSeconds,
        section_stats: d.sectionStats,
      })
      .select("*")
      .single();

    if (isMissingTable(insErr)) {
      return NextResponse.json(
        { error: "Run the latest SQL migration to save Daily Quiz history to your profile." },
        { status: 503 }
      );
    }
    if (insErr) throw new Error(insErr.message);

    return jsonNoStore({ ok: true, id: data.id }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save attempt." },
      { status: 500 }
    );
  }
}
