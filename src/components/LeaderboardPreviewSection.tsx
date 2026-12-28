"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Medal,
  Sparkles,
  Target,
} from "lucide-react";
import { formatDateTime, formatTimeTaken } from "@/lib/format";

export interface LeaderboardRow {
  rank: number;
  studentName: string;
  college: string;
  score: number;
  totalMarks: number;
  accuracy: number;
  timeTakenSeconds: number;
}

export interface LeaderboardExamItem {
  id: string;
  code: string;
  title: string;
  category: string;
  examDate?: string | null;
  plannedMarks?: number | null;
  durationMinutes: number;
  resultsPublished: boolean;
  isCustomSample?: boolean;
  linkExamId?: string | null;
  realResults: LeaderboardRow[];
  customSampleResults?: LeaderboardRow[];
}

const SAMPLE_PROFILES = [
  { name: "Aarav Sharma", college: "NIT Bhopal", pct: 0.94, acc: 96, timeFrac: 0.68 },
  { name: "Ananya Verma", college: "DTU Delhi", pct: 0.9, acc: 92, timeFrac: 0.72 },
  { name: "Rohan Kulkarni", college: "VIT Vellore", pct: 0.87, acc: 89, timeFrac: 0.76 },
  { name: "Priya Nair", college: "BITS Pilani", pct: 0.83, acc: 86, timeFrac: 0.79 },
  { name: "Karthik Reddy", college: "IIIT Hyderabad", pct: 0.8, acc: 82, timeFrac: 0.82 },
  { name: "Sneha Iyer", college: "NIT Surathkal", pct: 0.92, acc: 94, timeFrac: 0.66 },
  { name: "Vikram Patel", college: "SVNIT Surat", pct: 0.88, acc: 90, timeFrac: 0.73 },
  { name: "Ishita Gupta", college: "NSUT Delhi", pct: 0.85, acc: 88, timeFrac: 0.77 },
  { name: "Siddharth Joshi", college: "COEP Pune", pct: 0.81, acc: 84, timeFrac: 0.81 },
  { name: "Meera Krishnan", college: "PSG Tech Coimbatore", pct: 0.78, acc: 80, timeFrac: 0.84 },
];

function buildSampleLeaderboard(exam: LeaderboardExamItem, examIdx: number): LeaderboardRow[] {
  const totalMarks = exam.plannedMarks && exam.plannedMarks > 0 ? exam.plannedMarks : 100;
  const totalSeconds = Math.max(600, exam.durationMinutes * 60);
  const offset = (examIdx * 5) % SAMPLE_PROFILES.length;

  return Array.from({ length: 5 }, (_, i) => {
    const profile = SAMPLE_PROFILES[(offset + i) % SAMPLE_PROFILES.length];
    const score = Number((totalMarks * Math.max(0.7, profile.pct - (i === 0 ? 0 : 0.01 * (examIdx % 2)))).toFixed(totalMarks >= 50 ? 1 : 2));
    return {
      rank: i + 1,
      studentName: profile.name,
      college: profile.college,
      score: Math.min(totalMarks, score),
      totalMarks,
      accuracy: Math.max(70, profile.acc - (examIdx % 3)),
      timeTakenSeconds: Math.round(totalSeconds * Math.min(0.95, profile.timeFrac)),
    };
  }).sort((a, b) => b.score - a.score || a.timeTakenSeconds - b.timeTakenSeconds)
    .map((row, idx) => ({ ...row, rank: idx + 1 }));
}

function getRankBadge(rank: number) {
  if (rank === 1) {
    return {
      wrap: "border-indigo-300 bg-gradient-to-br from-indigo-50 via-white to-blue-50 ring-1 ring-indigo-200",
      pill: "bg-[#2B4EFF] text-white",
      icon: Award,
      iconColor: "text-amber-500",
    };
  }
  if (rank === 2) {
    return {
      wrap: "border-slate-300 bg-gradient-to-br from-slate-50 via-white to-slate-100/80",
      pill: "bg-slate-700 text-white",
      icon: Medal,
      iconColor: "text-slate-500",
    };
  }
  return {
    wrap: "border-cyan-200 bg-gradient-to-br from-cyan-50/70 via-white to-slate-50",
    pill: "bg-cyan-700 text-white",
    icon: Medal,
    iconColor: "text-cyan-600",
  };
}

export function LeaderboardPreviewSection({ exams }: { exams: LeaderboardExamItem[] }) {
  const [selectedId, setSelectedId] = useState<string>(exams[0]?.id ?? "");

  if (exams.length === 0) return null;

  const activeIndex = Math.max(
    0,
    exams.findIndex((e) => e.id === selectedId)
  );
  const activeExam = exams[activeIndex] ?? exams[0];

  // Strictly real published results ONLY when published & available;
  // otherwise use admin-configured custom sample rows if present, else fallback preview.
  const isOfficialPublished =
    activeExam.resultsPublished && activeExam.realResults.length > 0;
  const rows = isOfficialPublished
    ? activeExam.realResults
    : activeExam.isCustomSample && activeExam.customSampleResults
      ? activeExam.customSampleResults
      : buildSampleLeaderboard(activeExam, activeIndex);

  const podium = rows.slice(0, 3);
  const rest = rows.slice(3);

  return (
    <section id="leaderboard" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            Exam-Wise Standings
          </p>
          <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-[#0B1221] sm:text-4xl">
            Student Leaderboard &amp; Rankings
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Select an assessment below to view rankings. Once official results are published by our
            admin team, verified student standings automatically replace the sample preview.
          </p>
        </div>

        {isOfficialPublished ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-extrabold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Official Published Results
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800">
            <Clock className="h-3.5 w-3.5 text-amber-600" />
            Sample Preview • Official Ranks Publish After Exam
          </span>
        )}
      </div>

      {/* Exam selector tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {exams.map((ex) => {
          const active = ex.id === activeExam.id;
          const published = ex.resultsPublished && ex.realResults.length > 0;
          return (
            <button
              key={ex.id}
              type="button"
              onClick={() => setSelectedId(ex.id)}
              className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold transition ${
                active
                  ? "border-[#2B4EFF] bg-[#2B4EFF] text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#2B4EFF]/50 hover:bg-indigo-50/40"
              }`}
            >
              <span className="font-mono text-[11px] opacity-90">{ex.code}</span>
              <span className="hidden max-w-[180px] truncate sm:inline">{ex.title}</span>
              {published && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                    active ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  Live
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Leaderboard Card */}
      <div className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#2B4EFF]">
              {activeExam.category}
            </p>
            <h3 className="mt-0.5 text-lg font-extrabold text-[#0B1221] sm:text-xl">
              {activeExam.title}
            </h3>
            {activeExam.examDate && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-[#2B4EFF]" />
                Exam Date: {formatDateTime(activeExam.examDate)}
              </p>
            )}
          </div>
          <Link
            href={activeExam.linkExamId ? `/signup?examId=${activeExam.linkExamId}` : "/signup"}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#2B4EFF]"
          >
            Register for {activeExam.code} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Top 3 Podium */}
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {podium.map((entry) => {
            const style = getRankBadge(entry.rank);
            const Icon = style.icon;
            return (
              <div
                key={`${activeExam.id}-${entry.rank}`}
                className={`rounded-2xl border p-5 transition hover:-translate-y-0.5 hover:shadow-md ${style.wrap}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-extrabold ${style.pill}`}
                  >
                    Rank #{entry.rank}
                  </span>
                  <Icon className={`h-5 w-5 ${style.iconColor}`} />
                </div>

                <p className="mt-3 truncate text-base font-extrabold text-[#0B1221]">
                  {entry.studentName}
                </p>
                <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                  <GraduationCap className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {entry.college}
                </p>

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-200/70 pt-3 text-center">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Score</p>
                    <p className="font-mono text-xs font-extrabold text-[#0B1221]">
                      {entry.score}/{entry.totalMarks}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Accuracy</p>
                    <p className="font-mono text-xs font-extrabold text-emerald-700">
                      {entry.accuracy}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Time</p>
                    <p className="font-mono text-xs font-extrabold text-slate-700">
                      {formatTimeTaken(entry.timeTakenSeconds)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Ranks #4 - #5 Table */}
        {rest.length > 0 && (
          <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">College</th>
                  <th className="px-4 py-3 text-right">Score</th>
                  <th className="px-4 py-3 text-right">Accuracy</th>
                  <th className="px-4 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {rest.map((entry) => (
                  <tr key={`${activeExam.id}-${entry.rank}`} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-extrabold text-[#2B4EFF]">
                      #{entry.rank}
                    </td>
                    <td className="px-4 py-3 font-bold text-[#0B1221]">{entry.studentName}</td>
                    <td className="px-4 py-3 text-slate-600">{entry.college}</td>
                    <td className="px-4 py-3 text-right font-mono font-extrabold text-[#0B1221]">
                      {entry.score}/{entry.totalMarks}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                      {entry.accuracy}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-600">
                      {formatTimeTaken(entry.timeTakenSeconds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <p className="inline-flex items-center gap-1.5">
            <Target className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
            {isOfficialPublished
              ? "Verified standings generated directly from official published exam results."
              : "Illustrative preview showing how your exam rank card appears once official results are published."}
          </p>
          <Link
            href="/practice"
            className="font-bold text-[#2B4EFF] hover:underline"
          >
            Try Free Practice Mock →
          </Link>
        </div>
      </div>
    </section>
  );
}
