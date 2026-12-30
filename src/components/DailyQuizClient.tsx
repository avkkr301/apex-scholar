"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Flag,
  Flame,
  Loader2,
  Play,
  Share2,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
import {
  DAILY_QUIZ_DURATION_SECONDS,
  DAILY_QUIZ_POOL_LABEL,
  DAILY_QUIZ_SECTIONS,
  type DailyQuizQuestion,
  type DailyQuizSection,
} from "@/lib/daily-quiz";
import type { OptionKey } from "@/lib/types";
import { trackEvent } from "@/lib/analytics";
import { FocusReaderBar, useFocusReader } from "@/components/FocusReaderBar";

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

const STREAK_KEY = "apex_daily_quiz_streak_v2";
const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

function getPreviousDateKey(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function formatClock(totalSecs: number): string {
  const s = Math.max(0, Math.floor(totalSecs));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function DailyQuizClient({
  dateKey,
  questions,
  initialLeaderboard,
  durationSeconds = DAILY_QUIZ_DURATION_SECONDS,
  nextResetAtIso,
  initialUser,
}: {
  dateKey: string;
  questions: DailyQuizQuestion[];
  initialLeaderboard: DailyLeaderboardEntry[];
  durationSeconds?: number;
  nextResetAtIso?: string;
  initialUser?: { name: string; college: string } | null;
}) {
  const [phase, setPhase] = useState<"intro" | "playing" | "result">("intro");
  const [qIdx, setQIdx] = useState(0);
  const [sectionFilter, setSectionFilter] = useState<"ALL" | DailyQuizSection>("ALL");
  const { prefs: readerPrefs, update: updateReaderPrefs, containerClass: readerContainerClass, fontSizeClass: readerFontClass } = useFocusReader();
  const [solutionFilter, setSolutionFilter] = useState<"ALL" | "WRONG" | "SKIPPED" | DailyQuizSection>("ALL");
  const [answers, setAnswers] = useState<Record<string, OptionKey>>({});
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [timeLeft, setTimeLeft] = useState(durationSeconds);
  const [timeTaken, setTimeTaken] = useState(0);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [resetCountdown, setResetCountdown] = useState("");
  const [leaderboard, setLeaderboard] = useState<DailyLeaderboardEntry[]>(initialLeaderboard);

  const [streak, setStreak] = useState<StreakState>({
    current: 0,
    best: 0,
    totalPlayed: 0,
    lastDate: "",
  });

  // Profile auto-save state (for logged-in students)
  const [profileSaveStatus, setProfileSaveStatus] = useState<"idle" | "saving" | "saved" | "guest" | "error">("idle");
  const [profileSaveNote, setProfileSaveNote] = useState<string | null>(null);
  const submittedRef = useRef(false);

  // Leaderboard submit form
  const [playerName, setPlayerName] = useState(initialUser?.name ?? "");
  const [college, setCollege] = useState(initialUser?.college ?? "");
  const [savingScore, setSavingScore] = useState(false);
  const [scoreSaved, setScoreSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STREAK_KEY);
      if (raw) setStreak(JSON.parse(raw) as StreakState);
    } catch {
      // ignore
    }
  }, []);

  // Live 24h auto-reset countdown to 00:00 IST
  useEffect(() => {
    if (!nextResetAtIso) return;
    const targetMs = new Date(nextResetAtIso).getTime();
    const tick = () => {
      const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      setResetCountdown(formatClock(diff));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [nextResetAtIso]);

  const computeStats = (finalAnswers: Record<string, OptionKey>) => {
    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    const sectionStats: Record<string, { correct: number; wrong: number; skipped: number; total: number }> = {};
    for (const sec of DAILY_QUIZ_SECTIONS) {
      sectionStats[sec] = { correct: 0, wrong: 0, skipped: 0, total: 0 };
    }

    for (const q of questions) {
      const st = sectionStats[q.topic] ?? { correct: 0, wrong: 0, skipped: 0, total: 0 };
      st.total += 1;
      const picked = finalAnswers[q.id];
      if (!picked) {
        skipped += 1;
        st.skipped += 1;
      } else if (picked === q.correctOption) {
        correct += 1;
        st.correct += 1;
      } else {
        wrong += 1;
        st.wrong += 1;
      }
      sectionStats[q.topic] = st;
    }

    const attempted = correct + wrong;
    const accuracy = attempted > 0 ? Number(((correct / attempted) * 100).toFixed(1)) : 0;
    return { score: correct, correct, wrong, skipped, accuracy, sectionStats };
  };

  const finishQuiz = async (finalAnswers: Record<string, OptionKey>, secondsLeft: number) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setConfirmSubmit(false);

    const used = Math.max(1, durationSeconds - secondsLeft);
    setTimeTaken(used);
    setPhase("result");

    const stats = computeStats(finalAnswers);
    trackEvent("daily_quiz_complete", {
      score: stats.score,
      total: questions.length,
      accuracy: stats.accuracy,
    });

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
        lastScore: stats.score,
        lastTime: used,
      };
      try {
        localStorage.setItem(STREAK_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    // Auto-save day-by-day report into logged-in student's profile!
    if (initialUser) {
      setProfileSaveStatus("saving");
      setProfileSaveNote(null);
      try {
        const res = await fetch("/api/student/daily-quiz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quizDate: dateKey,
            score: stats.score,
            totalQuestions: questions.length,
            correctCount: stats.correct,
            wrongCount: stats.wrong,
            skippedCount: stats.skipped,
            timeSeconds: used,
            sectionStats: stats.sectionStats,
          }),
        });
        if (res.ok) {
          setProfileSaveStatus("saved");
          setProfileSaveNote("Saved to your Dashboard & Profile daily report!");
        } else if (res.status === 401) {
          setProfileSaveStatus("guest");
        } else {
          const json = await res.json().catch(() => ({}));
          setProfileSaveStatus("error");
          setProfileSaveNote(json.error ?? "Could not save report right now.");
        }
      } catch {
        setProfileSaveStatus("error");
        setProfileSaveNote("Network error while saving to your profile.");
      }
    } else {
      setProfileSaveStatus("guest");
    }
  };

  useEffect(() => {
    if (phase !== "playing") return;
    if (timeLeft <= 0) {
      finishQuiz(answers, 0);
      return;
    }
    const id = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeLeft]);

  const startQuiz = () => {
    submittedRef.current = false;
    setAnswers({});
    setMarked(new Set());
    setQIdx(0);
    setSectionFilter("ALL");
    setSolutionFilter("ALL");
    setTimeLeft(durationSeconds);
    setTimeTaken(0);
    setConfirmSubmit(false);
    setScoreSaved(false);
    setSaveError(null);
    setProfileSaveStatus("idle");
    setProfileSaveNote(null);
    setPhase("playing");
  };

  const resultStats = useMemo(() => computeStats(answers), [answers, questions]);

  const sectionCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const q of questions) {
      map[q.topic] = (map[q.topic] ?? 0) + 1;
    }
    return map;
  }, [questions]);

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
          score: resultStats.score,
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
    const text = `I scored ${resultStats.score}/${questions.length} (${resultStats.accuracy}% accuracy) in ${formatClock(timeTaken)} on today's SSC CGL 50-Q Daily Challenge (${dateKey})! Streak: ${streak.current} day(s) 🔥\nTry it free: https://apex-scholar.structurecrm.me/daily-quiz`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const currentQ = questions[qIdx];
  const answeredCount = Object.keys(answers).length;
  const visibleIndices = useMemo(() => {
    return questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => sectionFilter === "ALL" || q.topic === sectionFilter);
  }, [questions, sectionFilter]);

  const filteredSolutions = useMemo(() => {
    return questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => {
        const picked = answers[q.id];
        if (solutionFilter === "WRONG") return Boolean(picked) && picked !== q.correctOption;
        if (solutionFilter === "SKIPPED") return !picked;
        if (DAILY_QUIZ_SECTIONS.includes(solutionFilter as DailyQuizSection)) {
          return q.topic === solutionFilter;
        }
        return true;
      });
  }, [answers, questions, solutionFilter]);

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Left: Interactive Quiz Area */}
      <div className="min-w-0 space-y-5 lg:col-span-8">
        {/* Streak KPI Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-center">
            <p className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
              <Flame className="h-3.5 w-3.5 text-amber-600" /> Streak
            </p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-[#0B1221]">
              {streak.current} <span className="text-[11px] font-bold text-slate-500">d</span>
            </p>
          </div>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#2B4EFF]">
              Best Streak
            </p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-[#0B1221]">
              {streak.best} <span className="text-[11px] font-bold text-slate-500">d</span>
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
              Days Played
            </p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-[#0B1221]">
              {streak.totalPlayed}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Next Fresh Set
            </p>
            <p className="mt-1 font-mono text-base font-extrabold tabular-nums text-[#0B1221] sm:text-lg">
              {resetCountdown || "24h"}
            </p>
          </div>
        </div>

        {phase === "intro" && (
          <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-extrabold text-[#2B4EFF]">
              <Sparkles className="h-3.5 w-3.5" /> Auto-Updated Daily (00:00 IST) • {dateKey}
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#0B1221] sm:text-3xl">
              50 SSC CGL-Level Questions. 35 Minutes. Fresh Every 24 Hours!
            </h2>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-slate-600">
              Drawn from a <strong>{DAILY_QUIZ_POOL_LABEL} rotating SSC CGL question pool</strong>{" "}
              (curated PYQ concepts, verified fact-table matching sets, exact numericals &amp;
              16 reasoning patterns) — automatically refreshed every midnight IST with section-wise
              accuracy reports and detailed solutions.
            </p>

            {/* Section breakdown chips */}
            <div className="mx-auto grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
              {DAILY_QUIZ_SECTIONS.map((sec) => (
                <div
                  key={sec}
                  className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-center"
                >
                  <p className="text-[11px] font-bold text-slate-500">{sec}</p>
                  <p className="mt-0.5 text-lg font-extrabold text-[#0B1221]">
                    {sectionCounts[sec] ?? 0} Qs
                  </p>
                </div>
              ))}
            </div>

            {initialUser ? (
              <p className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Signed in as <strong>{initialUser.name}</strong> — your score will be saved to your
                Dashboard &amp; Profile report automatically!
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                Playing as guest —{" "}
                <Link href="/login" className="font-bold text-[#2B4EFF] hover:underline">
                  Sign in
                </Link>{" "}
                to track day-by-day history &amp; section stats inside your profile.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={startQuiz}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#2B4EFF] px-8 py-4 text-sm font-extrabold text-white shadow-lg shadow-[#2B4EFF]/25 transition hover:-translate-y-0.5 hover:bg-[#1E38CC]"
              >
                <Play className="h-4 w-4" /> Start Today&apos;s 50-Q Challenge
              </button>
              {initialUser && (
                <Link
                  href="/dashboard?tab=history"
                  className="rounded-2xl border border-slate-300 bg-white px-5 py-4 text-xs font-extrabold text-[#0B1221] hover:bg-slate-50"
                >
                  View My Daily Reports →
                </Link>
              )}
            </div>
          </div>
        )}

        {phase === "playing" && currentQ && (
          <div className="space-y-5">
            {/* Section Filter Tabs */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(["ALL", ...DAILY_QUIZ_SECTIONS] as const).map((sec) => {
                const count =
                  sec === "ALL" ? questions.length : sectionCounts[sec] ?? 0;
                const active = sectionFilter === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      setSectionFilter(sec);
                      if (sec !== "ALL") {
                        const firstInSec = questions.findIndex((q) => q.topic === sec);
                        if (firstInSec >= 0) setQIdx(firstInSec);
                      }
                    }}
                    className={`shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                      active
                        ? "bg-[#2B4EFF] text-white shadow-sm"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {sec === "ALL" ? `All (${count})` : `${sec} (${count})`}
                  </button>
                );
              })}
            </div>

            <div className={`space-y-5 rounded-3xl border p-5 shadow-sm transition-colors sm:p-7 ${readerContainerClass || "border-slate-200 bg-white"}`}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-extrabold text-[#2B4EFF]">
                    {currentQ.topic}
                  </span>
                  <span className={`text-xs font-bold ${readerPrefs.theme === "dark" ? "text-slate-300" : "text-slate-500"}`}>
                    Q{qIdx + 1} of {questions.length} • {answeredCount} answered
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <FocusReaderBar prefs={readerPrefs} onChange={updateReaderPrefs} compact />
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm font-extrabold tabular-nums ${
                      timeLeft <= 120
                        ? "bg-rose-100 text-rose-700 animate-pulse"
                        : "bg-slate-900 text-white"
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {formatClock(timeLeft)}
                  </span>
                </div>
              </div>

              <h3 className={`font-extrabold leading-relaxed ${readerFontClass || "text-base sm:text-lg"} ${readerPrefs.theme === "dark" ? "text-white" : ""}`}>
                <span className="mr-2 font-mono text-sm text-[#2B4EFF]">Q{qIdx + 1}.</span>
                {currentQ.text}
              </h3>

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
                          ? "border-[#2B4EFF] bg-indigo-50 font-bold text-[#0B1221] ring-2 ring-[#2B4EFF]/20"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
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

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={qIdx === 0}
                    onClick={() => setQIdx((i) => Math.max(0, i - 1))}
                    className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMarked((prev) => {
                        const next = new Set(prev);
                        if (next.has(currentQ.id)) next.delete(currentQ.id);
                        else next.add(currentQ.id);
                        return next;
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold ${
                      marked.has(currentQ.id)
                        ? "border-amber-400 bg-amber-50 text-amber-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    {marked.has(currentQ.id) ? "Marked" : "Review"}
                  </button>
                  {answers[currentQ.id] && (
                    <button
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => {
                          const next = { ...prev };
                          delete next[currentQ.id];
                          return next;
                        })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-500 hover:text-rose-600"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {qIdx < questions.length - 1 && (
                    <button
                      type="button"
                      onClick={() => setQIdx((i) => Math.min(questions.length - 1, i + 1))}
                      className="rounded-xl bg-[#0B1221] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      Next →
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmSubmit(true)}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
                  >
                    Submit Quiz
                  </button>
                </div>
              </div>
            </div>

            {/* 50-Question Palette */}
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                <span className="text-[#0B1221]">
                  Question Palette ({answeredCount}/{questions.length} answered)
                </span>
                <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded bg-emerald-500" /> Answered
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded bg-amber-400" /> Marked
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded bg-slate-200" /> Unanswered
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-10 gap-1.5 sm:grid-cols-10">
                {visibleIndices.map(({ q, idx }) => {
                  const isCurrent = idx === qIdx;
                  const isAnswered = Boolean(answers[q.id]);
                  const isMarked = marked.has(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setQIdx(idx)}
                      className={`h-8 rounded-lg font-mono text-[11px] font-extrabold transition ${
                        isCurrent
                          ? "bg-[#2B4EFF] text-white ring-2 ring-[#2B4EFF]/30"
                          : isMarked
                            ? "bg-amber-400 text-[#0B1221]"
                            : isAnswered
                              ? "bg-emerald-500 text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {phase === "result" && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-gradient-to-br from-[#060B18] via-[#132350] to-[#2B4EFF] p-6 text-white shadow-lg sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    SSC CGL 50-Q Daily Challenge • {dateKey}
                  </p>
                  <h2 className="mt-1 text-3xl font-extrabold tabular-nums sm:text-4xl">
                    {resultStats.score} / {questions.length}
                  </h2>
                  <p className="mt-1 text-sm text-indigo-100">
                    <strong>{resultStats.correct}</strong> Correct •{" "}
                    <strong>{resultStats.wrong}</strong> Wrong •{" "}
                    <strong>{resultStats.skipped}</strong> Skipped •{" "}
                    <strong>{resultStats.accuracy}%</strong> Accuracy • Time:{" "}
                    <strong>{formatClock(timeTaken)}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-600"
                  >
                    <Share2 className="h-3.5 w-3.5" /> Share Score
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

            {/* Auto-Save Status */}
            {profileSaveStatus === "saving" && (
              <div className="flex items-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-bold text-[#2B4EFF]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving today&apos;s report to your Student Profile...
              </div>
            )}
            {profileSaveStatus === "saved" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  {profileSaveNote}
                </span>
                <Link href="/dashboard?tab=history" className="text-[#2B4EFF] hover:underline">
                  Open Full Report →
                </Link>
              </div>
            )}
            {profileSaveStatus === "error" && profileSaveNote && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900">
                {profileSaveNote}
              </div>
            )}
            {profileSaveStatus === "guest" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs font-semibold text-indigo-900">
                <span>Sign in or create a free student account to save day-by-day Daily Quiz stats!</span>
                <Link href="/login" className="rounded-lg bg-[#2B4EFF] px-3 py-1.5 font-bold text-white">
                  Sign In
                </Link>
              </div>
            )}

            {/* Section-Wise Breakdown */}
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="mb-4 text-sm font-extrabold text-[#0B1221]">
                Section-Wise Performance Breakdown
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {DAILY_QUIZ_SECTIONS.map((sec) => {
                  const st = resultStats.sectionStats[sec] ?? {
                    correct: 0,
                    wrong: 0,
                    skipped: 0,
                    total: 0,
                  };
                  const pct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0;
                  return (
                    <div
                      key={sec}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-[#0B1221]">{sec}</span>
                        <span className="tabular-nums text-[#2B4EFF]">
                          {st.correct}/{st.total} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[10px] font-semibold text-slate-500">
                        ✓ {st.correct} Correct • ✗ {st.wrong} Wrong • − {st.skipped} Skipped
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Post to Today's Public Mini-Leaderboard */}
            {!scoreSaved ? (
              <form
                onSubmit={handleSaveToLeaderboard}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <p className="text-sm font-extrabold text-[#0B1221]">
                  Post Score to Today&apos;s Mini-Leaderboard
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#0B1221]">
                  Solutions &amp; Explanations ({filteredSolutions.length})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {(["ALL", "WRONG", "SKIPPED", ...DAILY_QUIZ_SECTIONS] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setSolutionFilter(f)}
                      className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                        solutionFilter === f
                          ? "bg-[#0B1221] text-white"
                          : "border border-slate-200 bg-white text-slate-600"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {filteredSolutions.map(({ q, idx }) => {
                const picked = answers[q.id];
                const ok = picked === q.correctOption;
                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl border p-4 ${
                      ok
                        ? "border-emerald-200 bg-emerald-50/40"
                        : !picked
                          ? "border-slate-200 bg-slate-50/70"
                          : "border-rose-200 bg-rose-50/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#0B1221]">
                        <span className="mr-1.5 font-mono text-xs text-slate-400">
                          Q{idx + 1}.
                        </span>
                        <span className="mr-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-[#2B4EFF]">
                          {q.topic}
                        </span>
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
      <aside className="space-y-5 lg:col-span-4">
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
                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <p className="font-extrabold text-emerald-700">
                      {entry.score}/{questions.length}
                    </p>
                    <p className="text-[10px] text-slate-400">{formatClock(entry.timeSeconds)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-3xl bg-[#0B1221] p-6 text-white">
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

      {/* Confirm Submit Modal */}
      {confirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 text-center shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#0B1221]">Submit 50-Q Daily Quiz?</h3>
            <p className="text-xs text-slate-600">
              Answered: <strong>{answeredCount}</strong> • Unanswered:{" "}
              <strong>{questions.length - answeredCount}</strong> • Marked:{" "}
              <strong>{marked.size}</strong>
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700"
              >
                Keep Solving
              </button>
              <button
                type="button"
                onClick={() => finishQuiz(answers, timeLeft)}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
              >
                Submit Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
