"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  RefreshCw,
  Target,
  Zap,
} from "lucide-react";
import type {
  DailyQuizAttemptRow,
  DailyQuizSectionStat,
  StudentDailyQuizReport,
} from "@/app/api/student/daily-quiz/route";
import { DAILY_QUIZ_SECTIONS } from "@/lib/daily-quiz";
import type { ExamResult } from "@/lib/types";

interface DailyQuizReportCardProps {
  liveResults?: ExamResult[];
  compact?: boolean;
}

const SECTION_STYLE: Record<
  string,
  { bar: string; badge: string; short: string }
> = {
  Reasoning: {
    bar: "bg-indigo-600",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
    short: "RS",
  },
  GK: {
    bar: "bg-emerald-600",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    short: "GK",
  },
  GS: {
    bar: "bg-amber-500",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    short: "GS",
  },
  "Current Affairs": {
    bar: "bg-sky-600",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
    short: "CA",
  },
};

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

function formatQuizDate(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const d = new Date(`${dateKey}T12:00:00Z`);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function getSectionAccuracy(stat?: DailyQuizSectionStat): number {
  if (!stat) return 0;
  const attempted = stat.correct + stat.wrong;
  if (attempted <= 0) return 0;
  return Math.round((stat.correct / attempted) * 100);
}

export function DailyQuizReportCard({
  liveResults = [],
  compact = false,
}: DailyQuizReportCardProps) {
  const [report, setReport] = useState<StudentDailyQuizReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetch("/api/student/daily-quiz", { cache: "no-store" });
      const text = await res.text();
      let json: unknown = null;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error("Unexpected response while loading daily quiz report.");
      }
      if (!res.ok) {
        const msg =
          json && typeof json === "object" && "error" in json
            ? String((json as { error?: string }).error ?? "")
            : "";
        throw new Error(msg || "Failed to load daily quiz stats.");
      }
      setReport(json as StudentDailyQuizReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadReport(false);
  }, [loadReport]);

  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === "visible") {
        loadReport(true);
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [loadReport]);

  const liveSummary = useMemo(() => {
    if (liveResults.length === 0) {
      return {
        count: 0,
        bestRank: null as number | null,
        avgPct: 0,
        avgAcc: 0,
        totalQuestions: 0,
        avgTimeSeconds: 0,
      };
    }
    const count = liveResults.length;
    const bestRank = Math.min(...liveResults.map((r) => r.rank));
    const avgPct = Number(
      (liveResults.reduce((s, r) => s + r.percentage, 0) / count).toFixed(1)
    );
    const avgAcc = Number(
      (liveResults.reduce((s, r) => s + r.accuracy, 0) / count).toFixed(1)
    );
    const totalQuestions = liveResults.reduce((s, r) => s + r.totalQuestions, 0);
    const avgTimeSeconds = Math.round(
      liveResults.reduce((s, r) => s + r.timeTakenSeconds, 0) / count
    );
    return { count, bestRank, avgPct, avgAcc, totalQuestions, avgTimeSeconds };
  }, [liveResults]);

  const sections = useMemo(() => {
    const summary = report?.sectionSummary ?? {};
    return DAILY_QUIZ_SECTIONS.map((name) => {
      const stat = summary[name] ?? { correct: 0, wrong: 0, skipped: 0, total: 0 };
      const acc = getSectionAccuracy(stat);
      return { name, stat, acc };
    });
  }, [report]);

  const visibleAttempts: DailyQuizAttemptRow[] = useMemo(() => {
    const list = report?.attempts ?? [];
    return compact ? list.slice(0, 5) : list;
  }, [report, compact]);

  if (loading && !report) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#2B4EFF]" />
          Loading your Daily 50-Q SSC Quiz stats...
        </div>
      </div>
    );
  }

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#2B4EFF]">
              <Zap className="h-4 w-4" />
            </span>
            <h3 className="text-base font-extrabold text-[#0B1221] sm:text-lg">
              {compact
                ? "Daily 50-Q SSC Quiz Stats"
                : "Daily 50-Q Quiz & Live Exam Report"}
            </h3>
            {(report?.currentStreak ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-700 border border-amber-200 tabular-nums">
                <Flame className="h-3 w-3" /> {report!.currentStreak}d Streak
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            50 SSC CGL pattern MCQs (Reasoning, GK, GS & Current Affairs) auto-rotate every 24 hours at 00:00 IST.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadReport(true)}
            disabled={refreshing}
            aria-label="Refresh daily quiz stats"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/daily-quiz"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#1E38CC]"
          >
            Take Today&apos;s 50-Q Quiz
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {report && !report.tableReady && (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
          Daily Quiz attempt history is almost ready — once the database update for{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
            daily_quiz_attempts
          </code>{" "}
          is applied, every completed quiz will save automatically to your profile.
        </div>
      )}

      {/* KPI Strip */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="truncate text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Days Attempted
          </p>
          <p className="mt-1 text-xl font-extrabold text-[#0B1221] tabular-nums">
            {report?.daysAttempted ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {report?.totalAttempts ?? 0} total attempts
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="truncate text-[11px] font-bold uppercase tracking-wide text-amber-700">
            Current Streak
          </p>
          <p className="mt-1 text-xl font-extrabold text-amber-800 tabular-nums">
            {report?.currentStreak ?? 0}d
          </p>
          <p className="mt-0.5 text-[11px] text-amber-700/80 tabular-nums">
            Best: {report?.bestStreak ?? 0}d
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5">
          <p className="truncate text-[11px] font-bold uppercase tracking-wide text-indigo-700">
            Best Score
          </p>
          <p className="mt-1 text-xl font-extrabold text-[#2B4EFF] tabular-nums">
            {report && report.totalAttempts > 0 ? `${report.bestScore}/50` : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-indigo-700/80 tabular-nums">
            Avg: {report && report.totalAttempts > 0 ? `${report.avgScore}/50` : "—"}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
          <p className="truncate text-[11px] font-bold uppercase tracking-wide text-emerald-700">
            Avg Accuracy
          </p>
          <p className="mt-1 text-xl font-extrabold text-emerald-700 tabular-nums">
            {report && report.totalAttempts > 0 ? `${report.avgAccuracy}%` : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-700/80 tabular-nums">
            {report?.totalQuestionsPracticed ?? 0} Qs practiced
          </p>
        </div>

        <div className="col-span-2 min-w-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:col-span-1">
          <p className="truncate text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Avg Time
          </p>
          <p className="mt-1 text-xl font-extrabold text-[#0B1221] tabular-nums">
            {report && report.totalAttempts > 0
              ? formatDuration(report.avgTimeSeconds)
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">35 min target</p>
        </div>
      </div>

      {/* Unified Side-by-Side: Daily Quiz vs Live Exams (Full Report Mode) */}
      {!compact && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-white p-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#2B4EFF]" />
              <h4 className="text-sm font-extrabold text-[#0B1221]">
                Daily 50-Q Practice Performance
              </h4>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-white bg-white/90 p-3">
                <p className="text-slate-500 font-semibold">Attempts / Days</p>
                <p className="mt-0.5 text-base font-extrabold text-[#0B1221] tabular-nums">
                  {report?.totalAttempts ?? 0} / {report?.daysAttempted ?? 0}d
                </p>
              </div>
              <div className="rounded-xl border border-white bg-white/90 p-3">
                <p className="text-slate-500 font-semibold">Avg Accuracy</p>
                <p className="mt-0.5 text-base font-extrabold text-emerald-700 tabular-nums">
                  {report && report.totalAttempts > 0 ? `${report.avgAccuracy}%` : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-white bg-white/90 p-3">
                <p className="text-slate-500 font-semibold">Questions Practiced</p>
                <p className="mt-0.5 text-base font-extrabold text-[#2B4EFF] tabular-nums">
                  {report?.totalQuestionsPracticed ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-white bg-white/90 p-3">
                <p className="text-slate-500 font-semibold">Avg Speed</p>
                <p className="mt-0.5 text-base font-extrabold text-[#0B1221] tabular-nums">
                  {report && report.totalAttempts > 0
                    ? formatDuration(report.avgTimeSeconds)
                    : "—"}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-white p-4">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-600" />
              <h4 className="text-sm font-extrabold text-[#0B1221]">
                Live Proctored Exam Performance
              </h4>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-white bg-white/90 p-3">
                <p className="text-slate-500 font-semibold">Published Scorecards</p>
                <p className="mt-0.5 text-base font-extrabold text-[#0B1221] tabular-nums">
                  {liveSummary.count}
                </p>
              </div>
              <div className="rounded-xl border border-white bg-white/90 p-3">
                <p className="text-slate-500 font-semibold">Avg Accuracy</p>
                <p className="mt-0.5 text-base font-extrabold text-emerald-700 tabular-nums">
                  {liveSummary.count > 0 ? `${liveSummary.avgAcc}%` : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-white bg-white/90 p-3">
                <p className="text-slate-500 font-semibold">Best Rank</p>
                <p className="mt-0.5 text-base font-extrabold text-amber-700 tabular-nums">
                  {liveSummary.bestRank !== null ? `#${liveSummary.bestRank}` : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-white bg-white/90 p-3">
                <p className="text-slate-500 font-semibold">Avg Score %</p>
                <p className="mt-0.5 text-base font-extrabold text-[#2B4EFF] tabular-nums">
                  {liveSummary.count > 0 ? `${liveSummary.avgPct}%` : "—"}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section-Wise Cumulative Accuracy Bars */}
      {(report?.totalAttempts ?? 0) > 0 && (
        <div className="mt-6">
          <div className="mb-3 flex items-center gap-2">
            <Target className="h-4 w-4 text-[#2B4EFF]" />
            <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
              Section-Wise Accuracy Breakdown
            </h4>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {sections.map(({ name, stat, acc }) => {
              const style = SECTION_STYLE[name] ?? {
                bar: "bg-slate-600",
                badge: "bg-slate-50 text-slate-700 border-slate-200",
                short: name.slice(0, 2).toUpperCase(),
              };
              const attempted = stat.correct + stat.wrong;
              return (
                <div
                  key={name}
                  className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-extrabold text-[#0B1221]">
                      {name}
                    </span>
                    <span className="shrink-0 text-xs font-extrabold text-slate-700 tabular-nums">
                      {attempted > 0 ? `${acc}%` : "—"}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
                      style={{ width: `${Math.min(100, Math.max(0, acc))}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                    {stat.correct} correct • {stat.wrong} wrong • {stat.skipped} skip
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Day-by-Day Attempt History */}
      <div className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#2B4EFF]" />
            <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
              {compact ? "Recent Daily Scores" : "Day-by-Day Daily Quiz History"}
            </h4>
          </div>
          {compact && (report?.attempts.length ?? 0) > 5 && (
            <span className="text-[11px] font-semibold text-slate-500">
              Showing latest 5 of {report!.attempts.length} attempts
            </span>
          )}
        </div>

        {visibleAttempts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-8 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-2 text-sm font-bold text-[#0B1221]">
              No Daily Quiz attempts recorded yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Attempt today&apos;s 50-question SSC CGL quiz to track your daily scores, streaks, and section-wise accuracy here.
            </p>
            <Link
              href="/daily-quiz"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#1E38CC]"
            >
              Start 50-Q Daily Quiz <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Breakdown</th>
                  <th className="px-4 py-3">Accuracy</th>
                  <th className="px-4 py-3">Sections (Correct/Total)</th>
                  <th className="px-4 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {visibleAttempts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/80 transition">
                    <td className="whitespace-nowrap px-4 py-3 font-bold text-[#0B1221]">
                      {formatQuizDate(a.quizDate)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-extrabold text-[#2B4EFF] tabular-nums">
                      {a.score} / {a.totalQuestions}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      <span className="font-bold text-emerald-700">✓{a.correctCount}</span>
                      <span className="mx-1.5 text-slate-300">•</span>
                      <span className="font-bold text-rose-600">✗{a.wrongCount}</span>
                      <span className="mx-1.5 text-slate-300">•</span>
                      <span className="text-slate-500">–{a.skippedCount}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
                          a.accuracy >= 75
                            ? "bg-emerald-50 text-emerald-700"
                            : a.accuracy >= 50
                              ? "bg-amber-50 text-amber-800"
                              : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {Number(a.accuracy).toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {DAILY_QUIZ_SECTIONS.map((sec) => {
                          const s = a.sectionStats?.[sec];
                          if (!s || s.total <= 0) return null;
                          const style = SECTION_STYLE[sec];
                          return (
                            <span
                              key={sec}
                              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${style.badge}`}
                            >
                              {style.short} {s.correct}/{s.total}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-600 tabular-nums">
                      <span className="inline-flex items-center justify-end gap-1">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {formatDuration(a.timeSeconds)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
