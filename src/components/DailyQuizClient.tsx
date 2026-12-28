"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Play,
  Share2,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
import type { DailyQuizQuestion } from "@/lib/daily-quiz";
import type { OptionKey } from "@/lib/types";

interface DailyLeaderboardEntry {
  id: string;
  playerName: string;
  college: string;
  score: number;
  timeSeconds: number;
}

interface StreakState {
  current: number;
  best: number;
  totalPlayed: number;
  lastDate: string;
  lastScore?: number;
  lastTime?: number;
}

const STREAK_KEY = "apex_daily_quiz_streak_v1";
const TOTAL_SECONDS = 120;
const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

function getPreviousDateKey(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function DailyQuizClient({
  dateKey,
  questions,
  initialLeaderboard,
}: {
  dateKey: string;
  questions: DailyQuizQuestion[];
  initialLeaderboard: DailyLeaderboardEntry[];
}) {
  const [phase, setPhase] = useState<"intro" | "playing" | "result">("intro");
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey>>({});
  const [timeLeft, setTimeLeft] = useState(TOTAL_SECONDS);
  const [timeTaken, setTimeTaken] = useState(0);
  const [leaderboard, setLeaderboard] = useState<DailyLeaderboardEntry[]>(initialLeaderboard);

  const [streak, setStreak] = useState<StreakState>({
    current: 0,
    best: 0,
    totalPlayed: 0,
    lastDate: "",
  });

  // Leaderboard submit form
  const [playerName, setPlayerName] = useState("");
  const [college, setCollege] = useState("");
  const [savingScore, setSavingScore] = useState(false);
  const [scoreSaved, setScoreSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STREAK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StreakState;
        setStreak(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const finishQuiz = (finalAnswers: Record<string, OptionKey>, secondsLeft: number) => {
    const used = Math.max(1, TOTAL_SECONDS - secondsLeft);
    setTimeTaken(used);
    setPhase("result");

    const finalScore = questions.reduce(
      (sum, q) => sum + (finalAnswers[q.id] === q.correctOption ? 1 : 0),
      0
    );

    setStreak((prev) => {
      let nextCurrent = prev.current;
      let nextTotal = prev.totalPlayed;
      if (prev.lastDate !== dateKey) {
        nextCurrent = prev.lastDate === getPreviousDateKey(dateKey) ? prev.current + 1 : 1;
        nextTotal = prev.totalPlayed + 1;
      }
      const next: StreakState = {
        current: nextCurrent,
        best: Math.max(prev.best, nextCurrent),
        totalPlayed: nextTotal,
        lastDate: dateKey,
        lastScore: finalScore,
        lastTime: used,
      };
      try {
        localStorage.setItem(STREAK_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (phase !== "playing") return;
    if (timeLeft <= 0) {
      finishQuiz(answers, 0);
      return;
    }
    const id = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeLeft]);

  const startQuiz = () => {
    setAnswers({});
    setQIdx(0);
    setTimeLeft(TOTAL_SECONDS);
    setTimeTaken(0);
    setScoreSaved(false);
    setSaveError(null);
    setPhase("playing");
  };

  const score = questions.reduce(
    (sum, q) => sum + (answers[q.id] === q.correctOption ? 1 : 0),
    0
  );

  const handleSaveToLeaderboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingScore || scoreSaved) return;
    setSavingScore(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/daily-quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerName: playerName.trim(),
          college: college.trim(),
          score,
          timeSeconds: Math.max(1, timeTaken),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSaveError(json.error ?? "Could not post score.");
        return;
      }
      setLeaderboard(json.leaderboard ?? leaderboard);
      setScoreSaved(true);
    } catch {
      setSaveError("Network error while posting your score.");
    } finally {
      setSavingScore(false);
    }
  };

  const handleShare = () => {
    const text = `I scored ${score}/5 in ${timeTaken}s on today's Apex Scholar Daily Challenge (${dateKey})! Current streak: ${streak.current} day(s) 🔥\nTry it free: https://apex-scholar.structurecrm.me/daily-quiz`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const currentQ = questions[qIdx];
  const mins = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const secs = String(timeLeft % 60).padStart(2, "0");

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Left: Interactive Quiz Card */}
      <div className="lg:col-span-8 space-y-5">
        {/* Streak KPI Strip */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-center">
            <p className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
              <Flame className="h-3.5 w-3.5 text-amber-600" /> Streak
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#0B1221]">
              {streak.current} <span className="text-xs font-bold text-slate-500">days</span>
            </p>
          </div>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#2B4EFF]">
              Best Streak
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#0B1221]">
              {streak.best} <span className="text-xs font-bold text-slate-500">days</span>
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
              Played
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#0B1221]">{streak.totalPlayed}</p>
          </div>
        </div>

        {phase === "intro" && (
          <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10 text-center space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-extrabold text-[#2B4EFF]">
              <Sparkles className="h-3.5 w-3.5" /> Free Daily Challenge • {dateKey}
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#0B1221] sm:text-3xl">
              5 Questions. 2 Minutes. Keep Your Streak Alive!
            </h2>
            <p className="mx-auto max-w-xl text-sm leading-relaxed text-slate-600">
              Fresh set every day across <strong>Aptitude, Reasoning, GK &amp; CS/SQL</strong>. No
              login needed — complete it in under 2 minutes, check detailed explanations, and join
              today&apos;s leaderboard.
            </p>

            {streak.lastDate === dateKey && (
              <p className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Already played today ({streak.lastScore ?? 0}/5 in {streak.lastTime ?? 0}s) — replay
                anytime to practice!
              </p>
            )}

            <div>
              <button
                type="button"
                onClick={startQuiz}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#2B4EFF] px-8 py-4 text-sm font-extrabold text-white shadow-lg shadow-[#2B4EFF]/25 transition hover:-translate-y-0.5 hover:bg-[#1E38CC]"
              >
                <Play className="h-4 w-4" /> Start Today&apos;s Challenge
              </button>
            </div>
          </div>
        )}

        {phase === "playing" && currentQ && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-extrabold text-[#2B4EFF]">
                  {currentQ.topic}
                </span>
                <span className="text-xs font-bold text-slate-500">
                  Question {qIdx + 1} of {questions.length}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm font-extrabold ${
                  timeLeft <= 20
                    ? "bg-rose-100 text-rose-700 animate-pulse"
                    : "bg-slate-900 text-white"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {mins}:{secs}
              </span>
            </div>

            {/* Progress dots */}
            <div className="flex gap-1.5">
              {questions.map((q, idx) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQIdx(idx)}
                  className={`h-2 flex-1 rounded-full transition ${
                    idx === qIdx
                      ? "bg-[#2B4EFF]"
                      : answers[q.id]
                        ? "bg-emerald-500"
                        : "bg-slate-200"
                  }`}
                  aria-label={`Go to question ${idx + 1}`}
                />
              ))}
            </div>

            <h3 className="text-lg font-extrabold leading-snug text-[#0B1221]">{currentQ.text}</h3>

            <div className="space-y-2.5">
              {OPTION_KEYS.map((key) => {
                const picked = answers[currentQ.id] === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: key }))}
                    className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left text-sm transition ${
                      picked
                        ? "border-[#2B4EFF] bg-indigo-50 ring-2 ring-[#2B4EFF]/20 font-bold text-[#0B1221]"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-extrabold ${
                        picked ? "bg-[#2B4EFF] text-white" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {key}
                    </span>
                    <span>{currentQ.options[key]}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={qIdx === 0}
                onClick={() => setQIdx((i) => Math.max(0, i - 1))}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"
              >
                ← Previous
              </button>
              {qIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setQIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="rounded-xl bg-[#0B1221] px-5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Next →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => finishQuiz(answers, timeLeft)}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
                >
                  Submit &amp; See Solutions
                </button>
              )}
            </div>
          </div>
        )}

        {phase === "result" && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-gradient-to-br from-[#060B18] via-[#132350] to-[#2B4EFF] p-6 text-white shadow-lg sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    Challenge Complete • {dateKey}
                  </p>
                  <h2 className="mt-1 text-3xl font-extrabold sm:text-4xl">
                    You scored {score} / {questions.length}
                  </h2>
                  <p className="mt-1 text-sm text-indigo-100">
                    Completed in <strong>{timeTaken}s</strong> • Streak:{" "}
                    <strong>{streak.current} day(s) 🔥</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-600"
                  >
                    <Share2 className="h-3.5 w-3.5" /> Challenge Friends
                  </button>
                  <button
                    type="button"
                    onClick={startQuiz}
                    className="rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                  >
                    Replay
                  </button>
                </div>
              </div>
            </div>

            {/* Post to Today's Leaderboard */}
            {!scoreSaved ? (
              <form
                onSubmit={handleSaveToLeaderboard}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
              >
                <p className="text-sm font-extrabold text-[#0B1221]">
                  Add Your Name to Today&apos;s Mini-Leaderboard
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Your name"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                  />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="Your college"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                  />
                  <button
                    type="submit"
                    disabled={savingScore}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC] disabled:opacity-60"
                  >
                    {savingScore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Post Score
                  </button>
                </div>
                {saveError && <p className="text-xs font-bold text-rose-600">{saveError}</p>}
              </form>
            ) : (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Posted to today&apos;s leaderboard! Check your rank on the right.
              </div>
            )}

            {/* Answer Key & Explanations */}
            <div className="space-y-3">
              <h3 className="text-base font-extrabold text-[#0B1221]">
                Detailed Solutions &amp; Explanations
              </h3>
              {questions.map((q, i) => {
                const picked = answers[q.id];
                const ok = picked === q.correctOption;
                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl border p-4 ${
                      ok
                        ? "border-emerald-200 bg-emerald-50/40"
                        : "border-rose-200 bg-rose-50/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#0B1221]">
                        <span className="mr-1.5 font-mono text-xs text-slate-400">Q{i + 1}.</span>
                        {q.text}
                      </p>
                      {ok ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                      )}
                    </div>
                    <p className="mt-2 text-xs text-slate-700">
                      Your answer:{" "}
                      <strong className={ok ? "text-emerald-700" : "text-rose-700"}>
                        {picked ? `${picked}. ${q.options[picked]}` : "Not answered"}
                      </strong>{" "}
                      • Correct:{" "}
                      <strong className="text-emerald-800">
                        {q.correctOption}. {q.options[q.correctOption]}
                      </strong>
                    </p>
                    <p className="mt-1.5 rounded-xl bg-white/80 px-3 py-2 text-xs text-slate-600">
                      <strong>Explanation:</strong> {q.explanation}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Right: Today's Mini-Leaderboard + CTA */}
      <aside className="lg:col-span-4 space-y-5">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1221]">
              <Award className="h-4 w-4 text-amber-500" /> Today&apos;s Top Scorers
            </h3>
            <span className="font-mono text-[10px] font-bold text-slate-400">{dateKey}</span>
          </div>

          {leaderboard.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              <Users className="mx-auto mb-2 h-7 w-7 text-slate-300" />
              Be the first on today&apos;s leaderboard!
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {leaderboard.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                    idx === 0
                      ? "border-indigo-200 bg-indigo-50/70"
                      : "border-slate-100 bg-slate-50/60"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-extrabold text-[#0B1221]">
                      <span className="mr-1.5 font-mono text-[#2B4EFF]">#{idx + 1}</span>
                      {entry.playerName}
                    </p>
                    <p className="truncate text-[10px] text-slate-500">{entry.college}</p>
                  </div>
                  <div className="shrink-0 text-right font-mono">
                    <p className="font-extrabold text-emerald-700">{entry.score}/5</p>
                    <p className="text-[10px] text-slate-400">{entry.timeSeconds}s</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-[#0B1221] p-6 text-white space-y-3">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
            Ready for Full Mock Exams?
          </p>
          <h4 className="text-lg font-extrabold leading-snug">
            Take a Proctored CBT Exam with All-India Rank &amp; Certificate
          </h4>
          <p className="text-xs leading-relaxed text-slate-300">
            Practice under real exam timers, review every solution permanently, and download your
            verified merit certificate.
          </p>
          <Link
            href="/exams"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2B4EFF] py-2.5 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
          >
            Explore Upcoming Exams <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </aside>
    </div>
  );
}
