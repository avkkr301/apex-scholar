"use client";

import { useState } from "react";
import {
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Languages,
  MinusCircle,
  Share2,
  Trophy,
  XCircle,
} from "lucide-react";
import type { ExamResult, OptionKey, PrizeTier } from "@/lib/types";
import { formatINR, formatTimeTaken } from "@/lib/format";
import { formatRankOrdinal, getPrizeForRank } from "@/lib/prizes";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface ResultReviewCardProps {
  result: ExamResult & {
    examTitle?: string;
    examCode?: string;
    prizeAmount?: number;
    prizeTiers?: PrizeTier[];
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
  const [copiedShare, setCopiedShare] = useState(false);
  const [reviewLang, setReviewLang] = useState<"en" | "hi">("en");
  const isTopper = result.rank === 1;
  const hasBilingual = result.breakdown.some((q) =>
    Boolean(q.textHi || q.explanationHi || (q.optionsHi && Object.keys(q.optionsHi).length > 0))
  );
  const prizeAward = getPrizeForRank(result.rank, result.prizeTiers, result.prizeAmount ?? 10000);
  const isPrizeWinner = Boolean(prizeAward);

  const handleShareSummary = async () => {
    const line = `I secured Rank #${result.rank}/${result.totalParticipants} (${result.score}/${result.totalMarks}, ${result.accuracy}% accuracy) in ${result.examTitle ?? "Apex Scholar Exam"}! Reg: ${result.regNo}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: result.examTitle ?? "Exam Result", text: line });
      } else {
        await navigator.clipboard.writeText(line);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2000);
      }
    } catch {
      // user canceled share
    }
  };

  const handleDownloadCertificate = () => {
    const win = window.open("", "_blank", "width=1050,height=740");
    if (!win) return;
    const title = isTopper
      ? "CERTIFICATE OF EXCELLENCE — RANK #1 TOPPER"
      : isPrizeWinner
        ? `CERTIFICATE OF ACHIEVEMENT — ${formatRankOrdinal(result.rank).toUpperCase()} PLACE`
        : result.passed
          ? "CERTIFICATE OF MERIT"
          : "CERTIFICATE OF PARTICIPATION";
    const prizeLine = prizeAward
      ? `<p class="prize">${escapeHtml(prizeAward.label)} — Winner of ${escapeHtml(formatINR(prizeAward.amount))} Cash Prize</p>`
      : "";
    const issueDate = new Date(result.generatedAt).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(result.regNo)} — Certificate</title>
  <style>
    @page { size: landscape; margin: 12mm; }
    body { margin: 0; padding: 24px; background: #f1f5f9; font-family: Georgia, serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; box-sizing: border-box; }
    .cert { width: 920px; background: #fff; padding: 48px 56px; border: 12px solid #0B1221; outline: 3px solid #F59E0B; outline-offset: -22px; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,0.12); }
    .brand { font-family: Arial, sans-serif; font-size: 13px; letter-spacing: 3px; font-weight: 800; color: #2B4EFF; text-transform: uppercase; }
    h1 { font-size: 28px; color: #0B1221; margin: 14px 0 6px; letter-spacing: 1px; }
    .sub { font-family: Arial, sans-serif; font-size: 12px; color: #64748b; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 24px; }
    .name { font-size: 42px; font-weight: bold; color: #0B1221; border-bottom: 2px solid #F59E0B; display: inline-block; padding: 0 28px 8px; margin: 8px 0 10px; }
    .college { font-family: Arial, sans-serif; font-size: 15px; color: #334155; margin: 4px 0 22px; }
    .desc { font-family: Arial, sans-serif; font-size: 14px; color: #475569; max-width: 680px; margin: 0 auto 14px; line-height: 1.6; }
    .exam { font-size: 22px; font-weight: bold; color: #2B4EFF; margin: 6px 0 14px; }
    .prize { display: inline-block; background: #FEF3C7; color: #92400E; border: 1px solid #F59E0B; font-family: Arial, sans-serif; font-size: 13px; font-weight: 800; padding: 6px 18px; border-radius: 999px; margin-bottom: 18px; }
    .stats { display: flex; justify-content: center; gap: 28px; font-family: Arial, sans-serif; margin: 22px 0 30px; }
    .stat { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px 20px; min-width: 110px; }
    .stat .lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #64748b; font-weight: 700; }
    .stat .val { font-size: 20px; font-weight: 800; color: #0B1221; margin-top: 2px; }
    .foot { display: flex; justify-content: space-between; align-items: flex-end; font-family: Arial, sans-serif; font-size: 11px; color: #64748b; border-top: 1px solid #E2E8F0; padding-top: 18px; }
    .sig { font-weight: 800; color: #0B1221; font-size: 13px; }
    .print-btn { position: fixed; top: 16px; right: 16px; background: #2B4EFF; color: #fff; border: none; padding: 10px 18px; border-radius: 10px; font-weight: 700; font-family: Arial, sans-serif; cursor: pointer; }
    @media print { body { background: #fff; padding: 0; } .cert { box-shadow: none; } .print-btn { display: none; } }
  </style>
</head>
<body>
  <button class="print-btn" onclick="window.print()">Download / Print PDF</button>
  <div class="cert">
    <p class="brand">Apex Scholar Arena</p>
    <h1>${escapeHtml(title)}</h1>
    <p class="sub">Official Proctored Competitive Examination</p>
    <p class="desc">This certifies that</p>
    <div class="name">${escapeHtml(result.studentName)}</div>
    <p class="college">${escapeHtml(result.college)}${result.course && result.course !== "—" ? " • " + escapeHtml(result.course) : ""}</p>
    <p class="desc">has successfully participated in the proctored competitive examination</p>
    <div class="exam">${escapeHtml(result.examTitle ?? "Competitive Exam")}</div>
    ${prizeLine}
    <div class="stats">
      <div class="stat"><div class="lbl">National Rank</div><div class="val">#${result.rank} / ${result.totalParticipants}</div></div>
      <div class="stat"><div class="lbl">Score</div><div class="val">${result.score} / ${result.totalMarks}</div></div>
      <div class="stat"><div class="lbl">Accuracy</div><div class="val">${result.accuracy}%</div></div>
      <div class="stat"><div class="lbl">Time Taken</div><div class="val">${escapeHtml(formatTimeTaken(result.timeTakenSeconds))}</div></div>
    </div>
    <div class="foot">
      <div><div class="sig">${escapeHtml(result.regNo)}</div><div>Registration No.</div></div>
      <div><div class="sig">${escapeHtml(issueDate)}</div><div>Date Issued</div></div>
      <div><div class="sig">Apex Scholar Board</div><div>Exam Controller</div></div>
    </div>
  </div>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${
        isTopper ? "border-amber-300 ring-1 ring-amber-200" : "border-slate-200"
      }`}
    >
      {/* Prize Winner Spotlight Banner */}
      {prizeAward && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-white ${
            isTopper
              ? "bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600"
              : "bg-gradient-to-r from-[#2B4EFF] via-indigo-600 to-violet-600"
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <Trophy className="h-4 w-4" />
            {isTopper
              ? `RANK #1 TOPPER — WINNER OF ${formatINR(prizeAward.amount)} PRIZE!`
              : `RANK #${result.rank} (${prizeAward.label.toUpperCase()}) — WINNER OF ${formatINR(prizeAward.amount)} PRIZE!`}
          </div>
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">
            {isTopper ? "Official Champion" : "Prize Winner"}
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

        {/* Actions Row: Certificate + Share + Answer Review */}
        {!hideStudentHeader && (
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleDownloadCertificate}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0B1221] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#2B4EFF]"
            >
              <Download className="h-3.5 w-3.5" />
              Download Certificate (PDF)
            </button>
            <button
              type="button"
              onClick={handleShareSummary}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              {copiedShare ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied!
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" /> Share Rank
                </>
              )}
            </button>
          </div>
        )}

        {/* Toggle Answer Key Review */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-[#0B1221] transition hover:bg-slate-100"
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
            {hasBilingual && (
              <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <Languages className="h-4 w-4 text-amber-700" />
                  Answer Review Language
                </span>
                <div className="inline-flex items-center rounded-lg border border-amber-300 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setReviewLang("en")}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-extrabold transition ${
                      reviewLang === "en"
                        ? "bg-[#0B1221] text-white"
                        : "text-slate-600 hover:text-[#0B1221]"
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewLang("hi")}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-extrabold transition ${
                      reviewLang === "hi"
                        ? "bg-amber-500 text-white"
                        : "text-slate-600 hover:text-[#0B1221]"
                    }`}
                  >
                    हिंदी
                  </button>
                </div>
              </div>
            )}
            {result.breakdown.map((q) => {
              const displayText =
                reviewLang === "hi" && q.textHi ? q.textHi : q.text;
              const displayExplanation =
                reviewLang === "hi" && q.explanationHi
                  ? q.explanationHi
                  : q.explanation;
              return (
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
                    {displayText}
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

                {q.imageUrl && (
                  <div className="mt-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={q.imageUrl}
                      alt={`Diagram for Q${q.order}`}
                      className="max-h-48 rounded-xl border border-slate-200 bg-white p-1.5 object-contain"
                    />
                  </div>
                )}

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
                          {reviewLang === "hi" && q.optionsHi?.[key]
                            ? q.optionsHi[key]
                            : q.options[key]}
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

                {displayExplanation && (
                  <p className="mt-3 rounded-xl bg-white/90 px-3 py-2 text-xs text-slate-600 border border-slate-200/80">
                    <strong className="text-[#0B1221]">
                      {reviewLang === "hi" && q.explanationHi ? "व्याख्या:" : "Explanation:"}
                    </strong>{" "}
                    {displayExplanation}
                  </p>
                )}
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
