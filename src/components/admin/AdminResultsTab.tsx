"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { ResultReviewCard } from "@/components/ResultReviewCard";
import { csvEscape, formatINR, formatTimeTaken } from "@/lib/format";
import { getPrizeForRank } from "@/lib/prizes";
import type { Exam, ExamResult, ViolationEvent } from "@/lib/types";
import type { AdminExamRow } from "./AdminExamsTab";

interface AdminResultRow extends ExamResult {
  violations: ViolationEvent[];
}

interface AdminResultsTabProps {
  exams: AdminExamRow[];
  initialExamId?: string;
  onChanged: () => void;
}

export function AdminResultsTab({
  exams,
  initialExamId,
  onChanged,
}: AdminResultsTabProps) {
  const [selectedExamId, setSelectedExamId] = useState(
    initialExamId || exams[0]?.id || ""
  );
  const [exam, setExam] = useState<Exam | null>(null);
  const [stats, setStats] = useState<{
    totalRegistered: number;
    approvedCount: number;
    submittedCount: number;
    inProgressCount: number;
    generatedCount: number;
    questionCount: number;
  } | null>(null);
  const [results, setResults] = useState<AdminResultRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [inspectResult, setInspectResult] = useState<AdminResultRow | null>(null);

  useEffect(() => {
    if (initialExamId) setSelectedExamId(initialExamId);
  }, [initialExamId]);

  const loadResults = useCallback(async (examId: string) => {
    if (!examId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/results/${examId}`, { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setExam(json.exam);
      setStats(json.stats);
      setResults(json.results ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResults(selectedExamId);
  }, [selectedExamId, loadResults]);

  const handleGenerate = async () => {
    if (!selectedExamId) return;
    setGenerating(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/results/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId: selectedExamId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage(json.error ?? "Failed to generate results.");
        return;
      }
      setMessage(
        `Auto-generated results & ranks for ${json.count} participating student(s) using the answer key!`
      );
      await loadResults(selectedExamId);
      onChanged();
    } finally {
      setGenerating(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!exam) return;
    setPublishing(true);
    setMessage(null);
    try {
      const next = !exam.resultsPublished;
      const res = await fetch("/api/admin/results/publish", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId: exam.id, published: next }),
      });
      const json = await res.json();
      if (res.ok) {
        setMessage(
          next
            ? "Results PUBLISHED! Every participating student can now permanently view their rank, stats, and full answer key review."
            : "Results unpublished (hidden from student dashboards)."
        );
        await loadResults(selectedExamId);
        onChanged();
      } else {
        setMessage(json.error ?? "Failed to update publish status.");
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleExportCsv = () => {
    if (!exam || results.length === 0) return;
    const headers = [
      "Rank",
      "Reg No",
      "Student Name",
      "College",
      "Course",
      "Email",
      "Mobile",
      "Score",
      "Total Marks",
      "Percentage",
      "Correct",
      "Wrong",
      "Unanswered",
      "Accuracy %",
      "Time Taken (s)",
      "Status",
      "Tab Switches",
      "Violations",
      "Prize Won (INR)",
      "Prize Label",
    ];
    const rows = results.map((r) => {
      const award = getPrizeForRank(r.rank, exam.prizeTiers, exam.prizeAmount);
      return [
        r.rank,
        r.regNo,
        r.studentName,
        r.college,
        r.course,
        r.email,
        r.mobile,
        r.score,
        r.totalMarks,
        r.percentage,
        r.correctCount,
        r.wrongCount,
        r.unansweredCount,
        r.accuracy,
        r.timeTakenSeconds,
        r.attemptStatus,
        r.tabSwitchCount,
        r.violationCount,
        award?.amount ?? 0,
        award?.label ?? "",
      ];
    });
    const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${exam.code}-results-leaderboard.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const topper = results.find((r) => r.rank === 1);

  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-[260px] flex-1">
            <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Select Exam to Auto-Grade & Publish Results
            </label>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="w-full max-w-md rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-[#0B1221]"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.code} — {ex.title} {ex.resultsPublished ? "✓ PUBLISHED" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={generating || !selectedExamId}
              onClick={handleGenerate}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Generate Results
            </button>

            <button
              type="button"
              disabled={publishing || !exam}
              onClick={handleTogglePublish}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50 ${
                exam?.resultsPublished
                  ? "bg-slate-700 hover:bg-slate-800"
                  : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {publishing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Award className="h-4 w-4" />
              )}
              {exam?.resultsPublished ? "Unpublish Results" : "Publish Results to Students"}
            </button>

            {results.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            )}
          </div>
        </div>

        {stats && (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <MiniStat label="Approved" value={stats.approvedCount} />
            <MiniStat label="Submitted" value={stats.submittedCount} />
            <MiniStat label="In Progress" value={stats.inProgressCount} />
            <MiniStat label="Generated" value={stats.generatedCount} />
            <MiniStat
              label="Publish State"
              value={exam?.resultsPublished ? "LIVE" : "DRAFT"}
              highlight={exam?.resultsPublished ? "emerald" : "amber"}
            />
          </div>
        )}
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {message}
        </div>
      )}

      {/* Topper Spotlight */}
      {topper && exam && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 p-5 text-white shadow-md">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20">
              <Trophy className="h-8 w-8" />
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-100">
                Rank #1 Topper • {formatINR(exam.prizeAmount)} Prize Winner
              </p>
              <h3 className="text-2xl font-extrabold">{topper.studentName}</h3>
              <p className="text-xs text-amber-50">
                {topper.college} • {topper.regNo}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-3xl font-extrabold">
              {topper.score}/{topper.totalMarks}
            </p>
            <p className="text-xs font-semibold text-amber-100">
              {topper.correctCount} Correct • {topper.accuracy}% Accuracy •{" "}
              {formatTimeTaken(topper.timeTakenSeconds)}
            </p>
          </div>
        </div>
      )}

      {/* Leaderboard Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#2B4EFF]" />
            Loading results leaderboard...
          </div>
        ) : results.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No generated results yet. Once students submit this exam, click{" "}
            <strong>Generate Results</strong> above to auto-grade from the answer key and compute
            ranks!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Stats (C / W / S)</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Prize</th>
                  <th className="px-4 py-3">Proctor Log</th>
                  <th className="px-4 py-3 text-right">Sheet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((r) => {
                  const award = exam
                    ? getPrizeForRank(r.rank, exam.prizeTiers, exam.prizeAmount)
                    : null;
                  return (
                  <tr
                    key={r.id}
                    className={
                      r.rank === 1
                        ? "bg-amber-50/50"
                        : award
                          ? "bg-indigo-50/25 hover:bg-indigo-50/50"
                          : "hover:bg-slate-50"
                    }
                  >
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-extrabold ${
                          r.rank === 1
                            ? "bg-amber-500 text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        #{r.rank}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#0B1221]">{r.studentName}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {r.regNo} • {r.college}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-extrabold text-[#0B1221]">
                        {r.score}/{r.totalMarks}
                      </p>
                      <p className="text-[11px] text-slate-500">{r.percentage}%</p>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">
                      <span className="text-emerald-600">{r.correctCount}</span> /{" "}
                      <span className="text-rose-600">{r.wrongCount}</span> /{" "}
                      <span className="text-slate-400">{r.unansweredCount}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {formatTimeTaken(r.timeTakenSeconds)}
                    </td>
                    <td className="px-4 py-3">
                      {award ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                            r.rank === 1
                              ? "bg-amber-100 text-amber-900"
                              : "bg-indigo-50 text-[#2B4EFF]"
                          }`}
                        >
                          <Trophy className="h-3 w-3" /> {formatINR(award.amount)}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {r.violationCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                          <AlertTriangle className="h-3 w-3" /> {r.tabSwitchCount} strikes (
                          {r.violationCount} logs)
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          Clean
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectResult(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#2B4EFF] hover:bg-indigo-50"
                      >
                        <Eye className="h-3.5 w-3.5" /> Review
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspect Student Sheet Modal */}
      {inspectResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#0B1221]">
                  {inspectResult.studentName} — Rank #{inspectResult.rank}
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {inspectResult.regNo} • {inspectResult.attemptStatus}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectResult(null)}
                className="rounded-xl bg-slate-100 p-2"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {inspectResult.violations.length > 0 && (
              <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                <p className="font-bold">Recorded Anti-Cheat Violation Logs ({inspectResult.violations.length})</p>
                <ul className="mt-2 space-y-1 font-mono text-[11px]">
                  {inspectResult.violations.map((v, i) => (
                    <li key={i}>
                      [{new Date(v.timestamp).toLocaleTimeString()}] {v.type}: {v.detail}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <ResultReviewCard
              result={{
                ...inspectResult,
                examTitle: exam?.title,
                examCode: exam?.code,
                prizeAmount: exam?.prizeAmount,
                prizeTiers: exam?.prizeTiers,
              }}
              defaultExpanded
              hideStudentHeader
            />
          </div>
        </div>
      )}
    </div>
  );
}

function MiniStat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string | number;
  highlight?: "emerald" | "amber";
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p
        className={`mt-0.5 text-lg font-extrabold ${
          highlight === "emerald"
            ? "text-emerald-600"
            : highlight === "amber"
              ? "text-amber-600"
              : "text-[#0B1221]"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
