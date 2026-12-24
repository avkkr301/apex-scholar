"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck2,
  Info,
  Share2,
  ShieldCheck,
  Trophy,
  X,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/format";
import { formatRankRange, getPrizeStats } from "@/lib/prizes";
import type { PrizeTier } from "@/lib/types";

export interface PublicExamPreview {
  id: string;
  code: string;
  title: string;
  category: string;
  description: string;
  examDate: string;
  durationMinutes: number;
  fee: number;
  prizeAmount: number;
  prizeDetails: string;
  prizeTiers?: PrizeTier[];
  negativeMarks: number;
  passingPercentage: number;
  maxTabSwitches: number;
  plannedQuestions?: number | null;
  plannedMarks?: number | null;
  instructions: string[];
}

export function ExamDetailsModal({ exam }: { exam: PublicExamPreview }) {
  const [open, setOpen] = useState(false);
  const prizeStats = getPrizeStats(exam.prizeTiers, exam.prizeAmount);

  const shareText = `Join ${exam.title} (${exam.code}) on Apex Scholar Arena! ${prizeStats.hasMultipleWinners ? `${prizeStats.totalWinners} Winners • Total Pool ${formatINR(prizeStats.totalPool)} (1st: ${formatINR(prizeStats.rankOnePrize)})` : `Topper wins ${formatINR(exam.prizeAmount)}`}. Date: ${formatDateTime(exam.examDate)}.`;

  const handleWhatsAppShare = () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/signup?examId=${exam.id}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${url}`)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#2B4EFF] hover:underline"
      >
        <Info className="h-3.5 w-3.5" />
        View Syllabus, Marking &amp; Rules
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#060B18]/75 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-extrabold text-slate-700">
                    {exam.code}
                  </span>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#2B4EFF]">
                    {exam.category}
                  </span>
                </div>
                <h3 className="mt-2 text-xl font-extrabold text-[#0B1221] sm:text-2xl">
                  {exam.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close exam details"
                className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-slate-600">{exam.description}</p>

            {/* Prize highlight + full tier ladder */}
            <div className="rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50 via-white to-yellow-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-amber-950">
                      {prizeStats.hasMultipleWinners
                        ? `1st Prize: ${formatINR(prizeStats.rankOnePrize)} • ${prizeStats.totalWinners} Winners!`
                        : `Topper Prize: ${formatINR(exam.prizeAmount)}`}
                    </p>
                    <p className="text-xs text-amber-800">{exam.prizeDetails}</p>
                  </div>
                </div>
                {prizeStats.hasMultipleWinners && (
                  <span className="rounded-xl bg-amber-200/80 px-3 py-1 text-xs font-extrabold text-amber-950">
                    Total Pool: {formatINR(prizeStats.totalPool)}
                  </span>
                )}
              </div>

              {prizeStats.resolved.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {prizeStats.resolved.map((tier, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-xl border border-amber-200/80 bg-white px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-extrabold text-[#0B1221]">
                          Rank {formatRankRange(tier.rankFrom, tier.rankTo)}
                        </span>
                        {tier.label && (
                          <span className="ml-1.5 text-[11px] text-slate-500">
                            • {tier.label}
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-extrabold text-emerald-700">
                        {formatINR(tier.amount)}
                        {tier.rankTo > tier.rankFrom ? " ea" : ""}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Key pattern stats (uses only admin-announced planned counts!) */}
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <Calendar className="h-4 w-4 text-[#2B4EFF]" />
                <p className="mt-1.5 text-[10px] font-bold uppercase text-slate-400">Date</p>
                <p className="font-bold text-[#0B1221]">{formatDateTime(exam.examDate)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <Clock className="h-4 w-4 text-[#2B4EFF]" />
                <p className="mt-1.5 text-[10px] font-bold uppercase text-slate-400">Duration</p>
                <p className="font-bold text-[#0B1221]">{exam.durationMinutes} Minutes</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <FileCheck2 className="h-4 w-4 text-[#2B4EFF]" />
                <p className="mt-1.5 text-[10px] font-bold uppercase text-slate-400">Pattern</p>
                <p className="font-bold text-[#0B1221]">
                  {exam.plannedQuestions && exam.plannedQuestions > 0
                    ? `${exam.plannedQuestions} MCQs`
                    : "TBA"}
                  {exam.plannedMarks && exam.plannedMarks > 0 ? ` • ${exam.plannedMarks}M` : ""}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <p className="mt-1.5 text-[10px] font-bold uppercase text-slate-400">Negative</p>
                <p className="font-bold text-[#0B1221]">
                  {exam.negativeMarks > 0 ? `−${exam.negativeMarks} Marks` : "None"}
                </p>
              </div>
            </div>

            {/* Instructions & Rules */}
            {exam.instructions.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  Syllabus Notes &amp; Exam Instructions
                </p>
                <ul className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-700">
                  {exam.instructions.map((rule, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-xs text-indigo-900">
              <strong>Tie-Break &amp; Proctoring:</strong> Ranks are sorted by{" "}
              <strong>(1) Higher Score</strong>, <strong>(2) Faster Completion Time</strong>, and{" "}
              <strong>(3) Fewer Violations</strong>. Max allowed strikes:{" "}
              <strong>{exam.maxTabSwitches}</strong>. Passing benchmark:{" "}
              <strong>{exam.passingPercentage}%</strong>.
            </div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share on WhatsApp
              </button>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Entry Fee</p>
                  <p className="text-lg font-extrabold text-[#0B1221]">
                    {exam.fee > 0 ? formatINR(exam.fee) : "FREE"}
                  </p>
                </div>
                <Link
                  href={`/signup?examId=${exam.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#1E38CC]"
                >
                  Join Exam <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
