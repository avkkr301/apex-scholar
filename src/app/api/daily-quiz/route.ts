import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getDailyQuizQuestions, getIstDateKey } from "@/lib/daily-quiz";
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
  score: z.number().int().min(0).max(5),
  timeSeconds: z.number().int().min(1).max(300),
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
      timeSeconds: Number(r.time_seconds ?? 120),
      createdAt: String(r.created_at ?? new Date().toISOString()),
    }));
  } catch {
    return [];
  }
}

export async function GET() {
  const dateKey = getIstDateKey();
  const questions = getDailyQuizQuestions(dateKey);
  const leaderboard = await fetchLeaderboard(dateKey);
  return jsonNoStore({ dateKey, questions, leaderboard });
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
      if (error.message?.includes("daily_quiz_scores") || error.code === "42P01") {
        return NextResponse.json(
          { error: "Daily leaderboard table isn't initialized yet. Your local streak is saved!" },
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
