"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck2,
  Info,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/format";

export interface PublicExamPreview {
  id: string;
  code: string;
  title: string;
  category: string;
  description: string;
  examDate: string;
  durationMinutes: number;
  fee: number;
  negativeMarks: number;
  passingPercentage: number;
  maxTabSwitches: number;
  plannedQuestions?: number | null;
  plannedMarks?: number | null;
  instructions: string[];
}

export function ExamDetailsModal({ exam }: { exam: PublicExamPreview }) {
  const [open, setOpen] = useState(false);

  // Lock background scroll & close on Escape while modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const shareText = `Check out ${exam.title} (${exam.code}) on Apex Scholar Arena — a timed, proctored online mock exam with instant rank analytics, full solutions, and verified merit certificate. Date: ${formatDateTime(exam.examDate)}.`;

  // Ensure displayed instructions never contradict the admin-configured negative marking
  const cleanedInstructions = exam.instructions.filter((rule) => {
    if (exam.negativeMarks > 0 && /no\s+negative\s+mark/i.test(rule)) return false;
    return true;
  });
  const markingInstruction =
    exam.negativeMarks > 0
      ? `Negative marking applies: −${exam.negativeMarks} mark(s) deducted for each incorrect answer.`
      : "No negative marking in this exam — attempt all questions confidently.";
  const displayInstructions = [
    markingInstruction,
    ...cleanedInstructions.filter(
      (r) => !(exam.negativeMarks === 0 && /no\s+negative\s+mark/i.test(r))
    ),
  ];

  const handleWhatsAppShare = () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/signup?examId=${exam.id}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${url}`)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  const modalContent =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`exam-modal-title-${exam.id}`}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-[#060B18]/80 p-3 backdrop-blur-sm sm:p-6"
            onClick={() => setOpen(false)}
          >
            <div
              className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Fixed Modal Header */}
              <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/90 px-5 py-4 sm:px-7 sm:py-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-white px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#0B1221] ring-1 ring-slate-200">
                      {exam.code}
                    </span>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#2B4EFF]">
                      {exam.category}
                    </span>
                  </div>
                  <h3
                    id={`exam-modal-title-${exam.id}`}
                    className="mt-2 text-lg font-extrabold leading-snug text-[#0B1221] sm:text-2xl"
                  >
                    {exam.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close exam details"
                  className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 hover:text-[#0B1221]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Scrollable Modal Body */}
              <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 space-y-5">
                <p className="text-sm leading-relaxed text-slate-700">{exam.description}</p>

                {/* What's included */}
                <div className="grid gap-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 sm:grid-cols-3">
                  <div className="flex items-center gap-2.5 text-xs font-bold text-[#0B1221]">
                    <BarChart3 className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
                    <span>All-India Rank &amp; Percentile</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-bold text-[#0B1221]">
                    <BookOpenCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Full Answer Key &amp; Solutions</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-bold text-[#0B1221]">
                    <Award className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>Verified Merit Certificate</span>
                  </div>
                </div>

                {/* Key pattern stats */}
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <Calendar className="h-4 w-4 text-[#2B4EFF]" />
                    <p className="mt-1.5 text-[10px] font-bold uppercase text-slate-400">Date</p>
                    <p className="font-bold text-[#0B1221]">{formatDateTime(exam.examDate)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <Clock className="h-4 w-4 text-[#2B4EFF]" />
                    <p className="mt-1.5 text-[10px] font-bold uppercase text-slate-400">
                      Duration
                    </p>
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
                    <p className="mt-1.5 text-[10px] font-bold uppercase text-slate-400">
                      Negative
                    </p>
                    <p className="font-bold text-[#0B1221]">
                      {exam.negativeMarks > 0 ? `−${exam.negativeMarks} Marks` : "None"}
                    </p>
                  </div>
                </div>

                {/* Instructions & Rules */}
                <div>
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Syllabus Notes &amp; Exam Instructions
                  </p>
                  <ul className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
                    {displayInstructions.map((rule, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs leading-relaxed text-indigo-950">
                  <strong>Evaluation &amp; Proctoring:</strong> Ranks are sorted by{" "}
                  <strong>(1) Higher Score</strong>, <strong>(2) Faster Completion Time</strong>,
                  and <strong>(3) Fewer Violations</strong>. Max allowed strikes:{" "}
                  <strong>{exam.maxTabSwitches}</strong>. Passing benchmark:{" "}
                  <strong>{exam.passingPercentage}%</strong>.
                </div>
              </div>

              {/* Fixed Modal Footer */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/90 px-5 py-4 sm:px-7">
                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-50"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share on WhatsApp
                </button>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Registration Fee
                    </p>
                    <p className="text-lg font-extrabold text-[#0B1221]">
                      {exam.fee > 0 ? formatINR(exam.fee) : "FREE"}
                    </p>
                  </div>
                  <Link
                    href={`/exams/${encodeURIComponent(exam.code.toLowerCase())}`}
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                  >
                    Open Full Page
                  </Link>
                  <Link
                    href={`/signup?examId=${exam.id}`}
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#1E38CC]"
                  >
                    Register Now <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-bold text-[#2B4EFF] transition hover:border-[#2B4EFF] hover:bg-indigo-100"
      >
        <Info className="h-3.5 w-3.5" />
        View Syllabus, Marking &amp; Rules
      </button>

      {modalContent}
    </>
  );
}
