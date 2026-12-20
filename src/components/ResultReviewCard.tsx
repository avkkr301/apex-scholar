"use client";

import { useState } from "react";
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MinusCircle,
  Trophy,
  XCircle,
} from "lucide-react";
import type { ExamResult, OptionKey } from "@/lib/types";
import { formatINR, formatTimeTaken } from "@/lib/format";

interface ResultReviewCardProps {
  result: ExamResult & {
    examTitle?: string;
    examCode?: string;
    prizeAmount?: number;
    topperName?: string | null;
    topperScore?: number | null;
  };
  defaultExpanded?: boolean;
  hideStudentHeader?: boolean;
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

export function ResultReviewCard({
  result,
  defaultExpanded = false,
  hideStudentHeader = false,
}: ResultReviewCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const isTopper = result.rank === 1;

  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${
        isTopper ? "border-amber-300 ring-1 ring-amber-200" : "border-slate-200"
      }`}
    >
      {/* Topper Spotlight Banner */}
      {isTopper && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 px-5 py-2.5 text-white">
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <Trophy className="h-4 w-4" />
            RANK #1 TOPPER — WINNER OF {formatINR(result.prizeAmount ?? 10000)} PRIZE!
          </div>
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">
            Official Champion
          </span>
        </div>
      )}

      <div className="p-5 sm:p-6">
        {!hideStudentHeader && (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {result.examCode && (
                  <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-[#2B4EFF]">
                    {result.examCode}
                  </span>
                )}
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    result.passed
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {result.passed ? "QUALIFIED" : "NOT QUALIFIED"}
                </span>
                <span className="font-mono text-xs text-slate-500">{result.regNo}</span>
              </div>
              <h3 className="mt-1.5 text-lg font-extrabold text-[#0B1221]">
                {result.examTitle ?? "Exam Result"}
              </h3>
              {result.topperName && !isTopper && (
                <p className="mt-0.5 text-xs text-slate-500">
                  Topper: <strong className="text-slate-700">{result.topperName}</strong> ({result.topperScore}/{result.totalMarks})
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5">
              <Award className={`h-7 w-7 ${isTopper ? "text-amber-500" : "text-[#2B4EFF]"}`} />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Your Rank
                </p>
                <p className="text-xl font-extrabold leading-none text-[#0B1221]">
                  #{result.rank}
                  <span className="ml-1 text-xs font-semibold text-slate-500">
                    / {result.totalParticipants}
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Stats Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold text-slate-500">Score</p>
            <p className="mt-0.5 text-lg font-extrabold text-[#0B1221]">
              {result.score}
              <span className="text-xs font-semibold text-slate-400">/{result.totalMarks}</span>
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <p className="text-[11px] font-semibold text-emerald-700">Correct</p>
            <p className="mt-0.5 text-lg font-extrabold text-emerald-700">{result.correctCount}</p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
            <p className="text-[11px] font-semibold text-rose-700">Wrong</p>
            <p className="mt-0.5 text-lg font-extrabold text-rose-700">{result.wrongCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold text-slate-500">Skipped</p>
            <p className="mt-0.5 text-lg font-extrabold text-slate-700">{result.unansweredCount}</p>
          </div>
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
            <p className="text-[11px] font-semibold text-indigo-700">Accuracy</p>
            <p className="mt-0.5 text-lg font-extrabold text-[#2B4EFF]">{result.accuracy}%</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              <Clock className="h-3 w-3" /> Time
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-[#0B1221]">
              {formatTimeTaken(result.timeTakenSeconds)}
            </p>
          </div>
        </div>

        {/* Toggle Answer Key Review */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-[#0B1221] transition hover:bg-slate-100"
        >
          {expanded ? (
            <>
              <ChevronUp className="h-4 w-4" />
              Hide Question-by-Question Answer Review
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4" />
              View All {result.totalQuestions} Questions — Your Answer vs Right Answer
            </>
          )}
        </button>

        {expanded && (
          <div className="mt-5 space-y-4">
            {result.breakdown.map((q) => (
              <div
                key={q.questionId}
                className={`rounded-2xl border p-4 ${
                  q.isCorrect
                    ? "border-emerald-200 bg-emerald-50/30"
                    : q.isUnanswered
                      ? "border-slate-200 bg-slate-50/50"
                      : "border-rose-200 bg-rose-50/30"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[#0B1221]">
                    <span className="mr-2 font-mono text-xs text-slate-400">Q{q.order}.</span>
                    {q.text}
                  </p>
                  <div className="flex items-center gap-2">
                    {q.isCorrect ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Correct (+{q.marksAwarded})
                      </span>
                    ) : q.isUnanswered ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                        <MinusCircle className="h-3.5 w-3.5" /> Unanswered (0)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                        <XCircle className="h-3.5 w-3.5" /> Wrong ({q.marksAwarded})
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {OPTION_KEYS.map((key) => {
                    const isRight = q.correctOption === key;
                    const isPicked = q.selectedOption === key;
                    let cls = "border-slate-200 bg-white text-slate-700";
                    if (isRight) cls = "border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold";
                    else if (isPicked && !isRight) cls = "border-rose-400 bg-rose-50 text-rose-900 font-semibold";

                    return (
                      <div
                        key={key}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${cls}`}
                      >
                        <span>
                          <strong className="mr-1.5 font-mono">{key}.</strong>
                          {q.options[key]}
                        </span>
                        <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide">
                          {isRight && isPicked
                            ? "Your Ans ✓"
                            : isRight
                              ? "Right Ans"
                              : isPicked
                                ? "Your Ans ✗"
                                : ""}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {q.explanation && (
                  <p className="mt-3 rounded-xl bg-white/90 px-3 py-2 text-xs text-slate-600 border border-slate-200/80">
                    <strong className="text-[#0B1221]">Explanation:</strong> {q.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
