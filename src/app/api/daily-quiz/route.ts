import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  DAILY_QUIZ_DURATION_SECONDS,
  DAILY_QUIZ_ENGINE_POOL_ESTIMATE,
  DAILY_QUIZ_POOL_LABEL,
  DAILY_QUIZ_TOTAL_QUESTIONS,
  getDailyQuizQuestionsWithCustomBank,
  getIstDateKey,
  getNextIstMidnightIso,
  type DailyQuizQuestion,
  type DailyQuizSection,
} from "@/lib/daily-quiz";
import type { OptionKey } from "@/lib/types";
import { jsonNoStore } from "@/lib/auth-guards";

export interface DailyLeaderboardEntry {
  id: string;
  playerName: string;
  college: string;
  score: number;
  timeSeconds: number;
  createdAt: string;
}

const submitSchema = z.object({
  playerName: z.string().trim().min(2, "Enter your name.").max(60),
  college: z.string().trim().min(2, "Enter your college name.").max(100),
  score: z.number().int().min(0).max(DAILY_QUIZ_TOTAL_QUESTIONS),
  timeSeconds: z.number().int().min(1).max(7200),
});

async function fetchLeaderboard(dateKey: string): Promise<DailyLeaderboardEntry[]> {
  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("daily_quiz_scores")
      .select("id, player_name, college, score, time_seconds, created_at")
      .eq("quiz_date", dateKey)
      .order("score", { ascending: false })
      .order("time_seconds", { ascending: true })
      .limit(15);
    if (error || !data) return [];
    return data.map((r) => ({
      id: String(r.id),
      playerName: String(r.player_name ?? "Student"),
      college: String(r.college ?? "—"),
      score: Number(r.score ?? 0),
      timeSeconds: Number(r.time_seconds ?? DAILY_QUIZ_DURATION_SECONDS),
      createdAt: String(r.created_at ?? new Date().toISOString()),
    }));
  } catch {
    return [];
  }
}

async function fetchCustomPool(): Promise<DailyQuizQuestion[]> {
  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("daily_quiz_bank")
      .select("id, topic, text, option_a, option_b, option_c, option_d, correct_option, explanation")
      .eq("active", true)
      .limit(2000);
    if (error || !data) return [];
    return data.map((r) => ({
      id: `db-${r.id}`,
      topic: r.topic as DailyQuizSection,
      text: String(r.text ?? ""),
      options: {
        A: String(r.option_a ?? ""),
        B: String(r.option_b ?? ""),
        C: String(r.option_c ?? ""),
        D: String(r.option_d ?? ""),
      },
      correctOption: String(r.correct_option ?? "A") as OptionKey,
      explanation: String(r.explanation ?? ""),
    }));
  } catch {
    return [];
  }
}

export async function GET() {
  const dateKey = getIstDateKey();
  const customPool = await fetchCustomPool();
  const questions = getDailyQuizQuestionsWithCustomBank(dateKey, customPool);
  const leaderboard = await fetchLeaderboard(dateKey);
  return jsonNoStore({
    dateKey,
    totalQuestions: questions.length,
    poolEstimate: DAILY_QUIZ_ENGINE_POOL_ESTIMATE + customPool.length,
    poolLabel: DAILY_QUIZ_POOL_LABEL,
    durationSeconds: DAILY_QUIZ_DURATION_SECONDS,
    nextResetAtIso: getNextIstMidnightIso(),
    questions,
    leaderboard,
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = submitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid score submission." },
      { status: 400 }
    );
  }

  const dateKey = getIstDateKey();
  try {
    const sb = getSupabaseAdmin();
    const { error } = await sb.from("daily_quiz_scores").insert({
      quiz_date: dateKey,
      player_name: parsed.data.playerName,
      college: parsed.data.college,
      score: parsed.data.score,
      time_seconds: parsed.data.timeSeconds,
    });
    if (error) {
      if (
        error.message?.includes("daily_quiz_scores") ||
        error.code === "42P01"
      ) {
        return NextResponse.json(
          { error: "Daily leaderboard table isn't initialized yet. Your local streak is saved!" },
          { status: 503 }
        );
      }
      if (error.message?.includes("daily_quiz_scores_score_check")) {
        return NextResponse.json(
          { error: "Please run the latest SQL migration to allow scores up to 50." },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    const leaderboard = await fetchLeaderboard(dateKey);
    return jsonNoStore({ ok: true, leaderboard }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to save score right now." }, { status: 500 });
  }
}
