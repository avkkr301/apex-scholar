"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Loader2,
  Lock,
  Maximize2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { formatDuration, formatINR } from "@/lib/format";
import type { AttemptStatus, OptionKey, SafeQuestion, ViolationType } from "@/lib/types";

interface ExamSessionPayload {
  exam: {
    id: string;
    code: string;
    title: string;
    category: string;
    durationMinutes: number;
    prizeAmount: number;
    negativeMarks: number;
    maxTabSwitches: number;
    instructions: string[];
    status: string;
    resultsPublished: boolean;
  };
  attempt: {
    id: string;
    regNo: string;
    startedAt: string;
    expiresAt: string;
    submittedAt?: string;
    status: AttemptStatus;
    answers: Record<string, OptionKey | null>;
    markedForReview: string[];
    tabSwitchCount: number;
    violationCount: number;
  };
  questions: SafeQuestion[];
  serverNow: string;
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

export default function ExamArenaPage() {
  const params = useParams<{ examId: string }>();
  const router = useRouter();
  const examId = params.examId;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ExamSessionPayload | null>(null);
  const [started, setStarted] = useState(false);
  const [pledgeChecked, setPledgeChecked] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey | null>>({});
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [warningModal, setWarningModal] = useState<{ title: string; message: string } | null>(
    null
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [finishedStatus, setFinishedStatus] = useState<AttemptStatus | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const clockOffsetRef = useRef(0);
  const lastViolationAtRef = useRef(0);
  const activeRef = useRef(false);
  const finishedRef = useRef(false);
  const expiresAtMsRef = useRef(0);

  const submitExam = useCallback(
    async (reason: "MANUAL" | "TIME_UP" | "CHEAT") => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      activeRef.current = false;
      setSubmitting(true);
      try {
        const res = await fetch(`/api/exams/${examId}/attempt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "submit", reason }),
        });
        const json = await res.json();
        setFinishedStatus(json.status ?? "SUBMITTED");
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      } catch {
        setFinishedStatus(reason === "CHEAT" ? "AUTO_SUBMITTED_CHEAT" : "SUBMITTED");
      } finally {
        setSubmitting(false);
        setConfirmSubmitOpen(false);
      }
    },
    [examId]
  );

  const reportViolation = useCallback(
    async (type: ViolationType, detail: string, countsAsStrike = true) => {
      if (!activeRef.current || finishedRef.current) return;
      // Debounce rapid duplicate blur+visibilitychange firing together (1.2s window)
      const now = Date.now();
      if (countsAsStrike && now - lastViolationAtRef.current < 1200) return;
      if (countsAsStrike) lastViolationAtRef.current = now;

      try {
        const res = await fetch(`/api/exams/${examId}/attempt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "log_violation", type, detail, countsAsStrike }),
        });
        const json = await res.json();
        if (typeof json.tabSwitchCount === "number") {
          setStrikes(json.tabSwitchCount);
        }
        if (json.autoSubmitted) {
          finishedRef.current = true;
          activeRef.current = false;
          setWarningModal(null);
          setFinishedStatus("AUTO_SUBMITTED_CHEAT");
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
          return;
        }
        if (countsAsStrike) {
          const max = json.maxTabSwitches ?? data?.exam.maxTabSwitches ?? 3;
          setWarningModal({
            title: `Anti-Cheat Violation Warning (${json.tabSwitchCount}/${max})`,
            message: `${detail}. Switching tabs, exiting fullscreen, or opening AI/Google tools is strictly prohibited. Reaching ${max} strikes will auto-submit your exam immediately.`,
          });
        }
      } catch {
        // ignore network hiccup during violation ping
      }
    },
    [data?.exam.maxTabSwitches, examId]
  );

  // Load exam session
  useEffect(() => {
    fetch(`/api/exams/${examId}/attempt`, { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login");
          return null;
        }
        const json = await res.json();
        if (!res.ok) {
          setError(json.error ?? "Unable to load exam.");
          return null;
        }
        return json as ExamSessionPayload;
      })
      .then((payload) => {
        if (!payload) return;
        setData(payload);
        setAnswers(payload.attempt.answers ?? {});
        setMarked(new Set(payload.attempt.markedForReview ?? []));
        setStrikes(payload.attempt.tabSwitchCount ?? 0);

        const serverMs = new Date(payload.serverNow).getTime();
        clockOffsetRef.current = serverMs - Date.now();
        expiresAtMsRef.current = new Date(payload.attempt.expiresAt).getTime();
        setRemainingSeconds(
          Math.max(0, Math.floor((expiresAtMsRef.current - serverMs) / 1000))
        );

        if (payload.attempt.status !== "IN_PROGRESS") {
          finishedRef.current = true;
          setFinishedStatus(payload.attempt.status);
        }
      })
      .catch(() => setError("Network error while loading exam."))
      .finally(() => setLoading(false));
  }, [examId, router]);

  // Countdown timer synced to server clock
  useEffect(() => {
    if (!started || finishedStatus) return;
    const timer = setInterval(() => {
      const nowServer = Date.now() + clockOffsetRef.current;
      const secs = Math.max(0, Math.floor((expiresAtMsRef.current - nowServer) / 1000));
      setRemainingSeconds(secs);
      if (secs <= 0 && !finishedRef.current) {
        submitExam("TIME_UP");
      }
    }, 500);
    return () => clearInterval(timer);
  }, [started, finishedStatus, submitExam]);

  // STRICT ANTI-CHEAT LISTENERS
  useEffect(() => {
    if (!started || finishedStatus) return;
    activeRef.current = true;

    const handleVisibility = () => {
      if (document.hidden) {
        reportViolation("TAB_SWITCH", "You switched away from the exam tab", true);
      }
    };

    const handleBlur = () => {
      reportViolation("WINDOW_BLUR", "Exam window lost focus (Alt+Tab / other app)", true);
    };

    const handleFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs && activeRef.current && !finishedRef.current) {
        reportViolation("FULLSCREEN_EXIT", "You exited fullscreen mode", true);
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      reportViolation("CONTEXT_MENU", "Right-click menu blocked", false);
    };

    const handleCopyCutPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      reportViolation("COPY_PASTE", `Clipboard ${e.type} blocked`, false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;

      const blockedCombo =
        e.key === "F12" ||
        e.key === "PrintScreen" ||
        (ctrl && ["c", "v", "x", "u", "s", "p", "a", "f", "t", "n", "w", "l", "k"].includes(key)) ||
        (ctrl && e.shiftKey && ["i", "j", "c", "k", "s"].includes(key));

      if (blockedCombo) {
        e.preventDefault();
        e.stopPropagation();
        reportViolation(
          "SHORTCUT_BLOCKED",
          `Blocked keyboard shortcut (${e.ctrlKey ? "Ctrl+" : ""}${e.shiftKey ? "Shift+" : ""}${e.key})`,
          e.key === "F12" || (ctrl && e.shiftKey && ["i", "j", "c"].includes(key))
        );
      }
    };

    const handleResize = () => {
      if (!activeRef.current || finishedRef.current) return;
      // Split-screen detection (e.g., side-by-side AI chat window)
      if (window.innerWidth < screen.availWidth * 0.72 && window.innerHeight > 300) {
        reportViolation(
          "SPLIT_SCREEN",
          "Browser window narrowed (possible split-screen AI/Google search detected)",
          false
        );
      }
      // Basic DevTools open heuristic
      const widthGap = window.outerWidth - window.innerWidth;
      const heightGap = window.outerHeight - window.innerHeight;
      if (widthGap > 240 || heightGap > 240) {
        reportViolation("DEVTOOLS_DETECTED", "Possible browser developer tools panel detected", true);
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (activeRef.current && !finishedRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("copy", handleCopyCutPaste);
    document.addEventListener("cut", handleCopyCutPaste);
    document.addEventListener("paste", handleCopyCutPaste);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleResize);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      activeRef.current = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("copy", handleCopyCutPaste);
      document.removeEventListener("cut", handleCopyCutPaste);
      document.removeEventListener("paste", handleCopyCutPaste);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [started, finishedStatus, reportViolation]);

  const enterFullscreenAndStart = async () => {
    try {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } catch {
      // Allow starting even if headless/restricted browser refuses fullscreen API, while still showing fullscreen indicator
      setIsFullscreen(false);
    }
    setStarted(true);
  };

  const reenterFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } catch {
      // ignore
    }
    setWarningModal(null);
  };

  const selectAnswer = async (questionId: string, option: OptionKey | null) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
    setSaving(true);
    try {
      const res = await fetch(`/api/exams/${examId}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_answer", questionId, option }),
      });
      const json = await res.json();
      if (json.autoSubmitted) {
        finishedRef.current = true;
        setFinishedStatus(json.status ?? "AUTO_SUBMITTED_TIME");
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleReview = async (questionId: string) => {
    const nextMarked = !marked.has(questionId);
    setMarked((prev) => {
      const copy = new Set(prev);
      if (nextMarked) copy.add(questionId);
      else copy.delete(questionId);
      return copy;
    });
    fetch(`/api/exams/${examId}/attempt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_review", questionId, marked: nextMarked }),
    }).catch(() => {});
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1221] text-white">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-400" />
        Preparing secure proctored exam arena...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F8FC] p-6 text-center">
        <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <Lock className="mx-auto h-12 w-12 text-rose-500" />
          <h1 className="mt-4 text-xl font-extrabold text-[#0B1221]">Access Restricted</h1>
          <p className="mt-2 text-sm text-slate-600">{error ?? "Unable to load exam."}</p>
          <Link
            href="/dashboard"
            className="mt-6 inline-block rounded-xl bg-[#2B4EFF] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#1E38CC]"
          >
            Back to Student Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // FINISHED / SUBMITTED SCREEN
  if (finishedStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] p-6">
        <div className="max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg">
          {finishedStatus === "AUTO_SUBMITTED_CHEAT" ? (
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <ShieldAlert className="h-9 w-9" />
            </div>
          ) : (
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>
          )}

          <h1 className="mt-5 text-2xl font-extrabold text-[#0B1221]">
            {finishedStatus === "AUTO_SUBMITTED_CHEAT"
              ? "Exam Auto-Submitted (Violation Limit Reached)"
              : finishedStatus === "AUTO_SUBMITTED_TIME"
                ? "Time's Up — Exam Auto-Submitted"
                : "Exam Submitted Successfully!"}
          </h1>

          <p className="mt-2 text-sm text-slate-600">
            {finishedStatus === "AUTO_SUBMITTED_CHEAT"
              ? "Multiple anti-cheat violations were logged and recorded for admin review. Your saved answers were submitted automatically."
              : `Your answers for ${data.exam.title} have been securely recorded. Once the admin generates and publishes results, your rank, score, and full answer key review will appear permanently on your dashboard.`}
          </p>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
            Registration No.:{" "}
            <strong className="font-mono text-[#2B4EFF]">{data.attempt.regNo}</strong> • Status:{" "}
            <strong className="font-mono">{finishedStatus}</strong>
          </div>

          <Link
            href="/dashboard"
            className="mt-7 inline-block rounded-xl bg-[#2B4EFF] px-6 py-3 text-sm font-bold text-white hover:bg-[#1E38CC]"
          >
            Return to Student Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // PRE-EXAM STRICT BRIEFING SCREEN
  if (!started) {
    return (
      <div className="min-h-screen bg-[#0B1221] p-4 text-white sm:p-8">
        <div className="mx-auto max-w-3xl rounded-3xl border border-white/15 bg-slate-900/90 p-6 shadow-2xl sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-300">
              <ShieldAlert className="h-3.5 w-3.5" /> Strict Proctored Exam Arena
            </span>
            <span className="font-mono text-xs text-slate-400">{data.attempt.regNo}</span>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">{data.exam.title}</h1>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-slate-400">Questions</p>
              <p className="mt-0.5 text-lg font-extrabold">{data.questions.length}</p>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-slate-400">Duration</p>
              <p className="mt-0.5 text-lg font-extrabold">{data.exam.durationMinutes} min</p>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-slate-400">Max Strikes</p>
              <p className="mt-0.5 text-lg font-extrabold text-rose-400">
                {data.exam.maxTabSwitches}
              </p>
            </div>
            <div className="rounded-xl bg-amber-500/15 p-3">
              <p className="text-amber-300">Topper Prize</p>
              <p className="mt-0.5 flex items-center gap-1 text-lg font-extrabold text-amber-400">
                <Trophy className="h-4 w-4" />
                {formatINR(data.exam.prizeAmount)}
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Anti-Cheat Rules (Close ALL other tabs before starting!)
            </p>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-200">
              {data.exam.instructions.map((rule, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="mt-0.5 font-mono font-bold text-amber-400">{i + 1}.</span>
                  {rule}
                </li>
              ))}
              <li className="flex items-start gap-2.5 text-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                Note: Please close Google, ChatGPT, Gemini, and all background tabs/windows now.
                Switching tabs or exiting fullscreen triggers immediate violation strikes and
                auto-submits at {data.exam.maxTabSwitches}/{data.exam.maxTabSwitches}.
              </li>
            </ul>
          </div>

          <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-white/15 bg-white/5 p-4 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={pledgeChecked}
              onChange={(e) => setPledgeChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#2B4EFF]"
            />
            <span>
              I pledge that I have closed all other tabs, AI tools, and search engines. I agree to
              strict fullscreen monitoring and understand my exam will auto-submit if violations
              reach {data.exam.maxTabSwitches}.
            </span>
          </label>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
            >
              Cancel & Go Back
            </Link>
            <button
              type="button"
              disabled={!pledgeChecked}
              onClick={enterFullscreenAndStart}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-6 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-[#1E38CC] disabled:opacity-40"
            >
              <Maximize2 className="h-4 w-4" />
              Enter Fullscreen & Start Timed Exam
            </button>
          </div>
        </div>
      </div>
    );
  }

  // LIVE PROCTORED EXAM UI
  const currentQ = data.questions[currentIndex];
  const answeredCount = Object.values(answers).filter(Boolean).length;
  const urgent = remainingSeconds <= 120;

  return (
    <div className="exam-lockdown min-h-screen bg-[#F4F6FB] flex flex-col">
      <div className="exam-print-block p-10 text-center font-bold text-rose-700">
        Printing exam questions is strictly prohibited.
      </div>

      {/* Sticky Proctoring Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-[#0B1221] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold">{data.exam.title}</p>
            <p className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="font-mono">{data.attempt.regNo}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <ShieldCheck className="h-3 w-3" /> Proctored Active
              </span>
              {saving && <span className="text-amber-300">Saving...</span>}
            </p>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Strike Counter */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                strikes > 0
                  ? "border-rose-400/50 bg-rose-500/20 text-rose-200"
                  : "border-white/15 bg-white/10 text-slate-200"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Strikes: {strikes}/{data.exam.maxTabSwitches}
            </div>

            {/* Live Server-Synced Timer */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-mono text-sm font-extrabold ${
                urgent
                  ? "bg-rose-600 text-white animate-pulse"
                  : "bg-amber-400 text-[#0B1221]"
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatDuration(remainingSeconds)}
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Send className="h-3.5 w-3.5" />
              Submit
            </button>
          </div>
        </div>
      </header>

      {!isFullscreen && (
        <div className="bg-amber-500 px-4 py-2 text-center text-xs font-bold text-[#0B1221]">
          Recommended: Stay in Fullscreen Mode during the exam.{" "}
          <button
            type="button"
            onClick={reenterFullscreen}
            className="ml-2 rounded-lg bg-[#0B1221] px-2.5 py-1 text-[11px] font-bold text-white"
          >
            Re-enter Fullscreen
          </button>
        </div>
      )}

      {/* Main Split Content */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left: Question Card */}
        <div className="lg:col-span-8 flex flex-col">
          <div className="flex-1 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <span className="rounded-lg bg-indigo-50 px-3 py-1 font-mono text-xs font-extrabold text-[#2B4EFF]">
                Question {currentIndex + 1} of {data.questions.length}
              </span>
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                  +{currentQ.marks} Marks
                </span>
                {data.exam.negativeMarks > 0 && (
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-rose-700">
                    −{data.exam.negativeMarks} Wrong
                  </span>
                )}
              </div>
            </div>

            <h2 className="mt-6 text-lg font-bold leading-relaxed text-[#0B1221] sm:text-xl">
              {currentQ.text}
            </h2>

            <div className="mt-6 space-y-3">
              {OPTION_KEYS.map((key) => {
                const selected = answers[currentQ.id] === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => selectAnswer(currentQ.id, key)}
                    className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
                      selected
                        ? "border-[#2B4EFF] bg-indigo-50/80 ring-2 ring-[#2B4EFF]/20"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-extrabold ${
                        selected
                          ? "bg-[#2B4EFF] text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {key}
                    </span>
                    <span className="text-sm font-semibold text-[#0B1221]">
                      {currentQ.options[key]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleReview(currentQ.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                    marked.has(currentQ.id)
                      ? "border-amber-400 bg-amber-50 text-amber-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {marked.has(currentQ.id) ? "Marked for Review" : "Mark for Review"}
                </button>
                <button
                  type="button"
                  onClick={() => selectAnswer(currentQ.id, null)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50"
                >
                  Clear Choice
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-[#0B1221] hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </button>
                <button
                  type="button"
                  disabled={currentIndex === data.questions.length - 1}
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(data.questions.length - 1, i + 1))
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-40"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Question Navigator Palette */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-[#0B1221]">Question Navigator</h3>
            <p className="mt-1 text-xs text-slate-500">
              Answered: <strong>{answeredCount}</strong> / {data.questions.length}
            </p>

            <div className="mt-4 grid grid-cols-5 gap-2">
              {data.questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = Boolean(answers[q.id]);
                const isMarked = marked.has(q.id);
                let cls = "border-slate-200 bg-slate-50 text-slate-600";
                if (isMarked) cls = "border-amber-400 bg-amber-100 text-amber-900";
                else if (isAnswered) cls = "border-emerald-400 bg-emerald-100 text-emerald-900";
                if (isCurrent) cls += " ring-2 ring-[#2B4EFF] ring-offset-1";

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-10 rounded-xl border font-mono text-xs font-bold transition ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4 text-[11px] text-slate-500">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-emerald-200 border border-emerald-400" />
                Answered
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-amber-200 border border-amber-400" />
                Marked Review
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-slate-100 border border-slate-300" />
                Not Answered
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded ring-2 ring-[#2B4EFF] bg-white" />
                Current
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Send className="h-3.5 w-3.5" /> Finish & Submit Exam
            </button>
          </div>
        </aside>
      </main>

      {/* STRICT ANTI-CHEAT WARNING OVERLAY */}
      {warningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-rose-950/95 p-6 text-white backdrop-blur-md">
          <div className="max-w-md rounded-3xl border-2 border-rose-400 bg-[#0B1221] p-8 text-center shadow-2xl">
            <ShieldAlert className="mx-auto h-14 w-14 text-rose-500 animate-pulse" />
            <h2 className="mt-4 text-xl font-extrabold text-rose-400">{warningModal.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-200">{warningModal.message}</p>
            <button
              type="button"
              onClick={reenterFullscreen}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white hover:bg-rose-700"
            >
              <Maximize2 className="h-4 w-4" />
              I Understand — Return to Fullscreen Exam
            </button>
          </div>
        </div>
      )}

      {/* CONFIRM SUBMIT MODAL */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="max-w-md rounded-3xl bg-white p-7 text-center shadow-2xl">
            <h2 className="text-xl font-extrabold text-[#0B1221]">Submit Your Exam?</h2>
            <p className="mt-2 text-sm text-slate-600">
              You have answered <strong>{answeredCount}</strong> out of{" "}
              <strong>{data.questions.length}</strong> questions. Once submitted, you cannot change
              your answers.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Continue Exam
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitExam("MANUAL")}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Yes, Submit Now"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
