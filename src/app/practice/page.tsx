"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Maximize2,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  XCircle,
} from "lucide-react";
import { ScratchpadCalcDrawer } from "@/components/exam/ScratchpadCalcDrawer";
import { formatDuration } from "@/lib/format";
import type { OptionKey } from "@/lib/types";

interface SampleQ {
  id: string;
  text: string;
  options: Record<OptionKey, string>;
  correct: OptionKey;
  explanation: string;
}

const SAMPLE_QUESTIONS: SampleQ[] = [
  {
    id: "p1",
    text: "If a student solves 3 questions every 4 minutes, how many questions will they solve in 20 minutes at the same speed?",
    options: { A: "12", B: "15", C: "18", D: "24" },
    correct: "B",
    explanation: "In 20 minutes there are 5 blocks of 4 minutes → 5 × 3 = 15 questions.",
  },
  {
    id: "p2",
    text: "What is the time complexity of binary search on a sorted array of n elements?",
    options: { A: "O(1)", B: "O(log n)", C: "O(n)", D: "O(n log n)" },
    correct: "B",
    explanation: "Binary search cuts the search interval in half at every step → O(log n).",
  },
  {
    id: "p3",
    text: "Which keyboard shortcut selects Option B while taking an exam on Apex Scholar Arena?",
    options: { A: "Ctrl + B", B: "Press B or 2", C: "Shift + M", D: "Escape" },
    correct: "B",
    explanation: "A–D (or 1–4) select options directly, ←/→ navigate, M marks for review, and C clears.",
  },
];

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

export default function PracticeExamPage() {
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey | null>>({});
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(180);
  const [darkMode, setDarkMode] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);

  useEffect(() => {
    if (!started || finished) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setFinished(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [started, finished]);

  useEffect(() => {
    if (!started || finished) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === "TEXTAREA" || target?.tagName === "INPUT") return;
      const k = e.key.toLowerCase();
      const q = SAMPLE_QUESTIONS[idx];
      if (!q) return;
      if (["a", "b", "c", "d"].includes(k)) {
        setAnswers((p) => ({ ...p, [q.id]: k.toUpperCase() as OptionKey }));
      } else if (["1", "2", "3", "4"].includes(k)) {
        setAnswers((p) => ({ ...p, [q.id]: OPTION_KEYS[Number(k) - 1] }));
      } else if (e.key === "ArrowRight") {
        setIdx((i) => Math.min(SAMPLE_QUESTIONS.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setIdx((i) => Math.max(0, i - 1));
      } else if (k === "m") {
        setMarked((prev) => {
          const next = new Set(prev);
          if (next.has(q.id)) next.delete(q.id);
          else next.add(q.id);
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started, finished, idx]);

  const reset = () => {
    setAnswers({});
    setMarked(new Set());
    setIdx(0);
    setSecondsLeft(180);
    setFinished(false);
    setStarted(true);
  };

  if (!started) {
    return (
      <div className="min-h-screen bg-[#060B18] p-4 text-white flex items-center justify-center">
        <div className="w-full max-w-xl rounded-3xl border border-white/15 bg-slate-900/90 p-8 shadow-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" /> Free Warm-Up Sandbox
          </span>
          <h1 className="mt-4 text-3xl font-extrabold">3-Question Practice Exam</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Try the exact exam interface before exam day — test keyboard shortcuts (A–D / 1–4,
            ←/→, M), the built-in calculator &amp; scratchpad, dark mode, and fullscreen with{" "}
            <strong>zero effect on your real score or strikes</strong>.
          </p>
          <div className="mt-6 grid grid-cols-3 gap-3 text-center text-xs">
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-slate-400">Questions</p>
              <p className="mt-0.5 text-lg font-extrabold">3</p>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-slate-400">Timer</p>
              <p className="mt-0.5 text-lg font-extrabold">3 min</p>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-slate-400">Strikes</p>
              <p className="mt-0.5 text-lg font-extrabold text-emerald-400">OFF</p>
            </div>
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-4 py-3 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Dashboard
            </Link>
            <button
              type="button"
              onClick={() => {
                document.documentElement.requestFullscreen?.().catch(() => {});
                setStarted(true);
              }}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] px-6 py-3 text-sm font-extrabold text-white hover:bg-[#1E38CC]"
            >
              <Maximize2 className="h-4 w-4" /> Start Practice Run
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (finished) {
    const score = SAMPLE_QUESTIONS.filter((q) => answers[q.id] === q.correct).length;
    return (
      <div className="min-h-screen bg-[#F7F8FC] p-4 sm:p-8">
        <div className="mx-auto max-w-3xl space-y-5">
          <div className="rounded-3xl bg-[#0B1221] p-7 text-center text-white shadow-lg">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Practice Run Complete
            </p>
            <h1 className="mt-2 text-3xl font-extrabold">
              You scored {score} / {SAMPLE_QUESTIONS.length}!
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              You&apos;re ready for the real proctored exam arena.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Try Again
              </button>
              <Link
                href="/dashboard"
                className="rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1E38CC]"
              >
                Return to Dashboard
              </Link>
            </div>
          </div>

          {SAMPLE_QUESTIONS.map((q, i) => {
            const picked = answers[q.id];
            const right = picked === q.correct;
            return (
              <div
                key={q.id}
                className={`rounded-2xl border bg-white p-5 ${
                  right ? "border-emerald-300" : "border-rose-200"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[#0B1221]">
                    Q{i + 1}. {q.text}
                  </p>
                  {right ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Right
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                      <XCircle className="h-3.5 w-3.5" /> Ans: {q.correct}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-600">{q.explanation}</p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const currentQ = SAMPLE_QUESTIONS[idx];

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        darkMode ? "bg-slate-950 text-slate-100" : "bg-[#F4F6FB] text-[#0B1221]"
      }`}
    >
      <header className="sticky top-0 z-20 bg-[#0B1221] text-white shadow-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div>
            <p className="text-sm font-extrabold">Practice Sandbox (No Strikes)</p>
            <p className="text-[11px] text-emerald-300">
              Try A–D / 1–4, ←/→, M, Calculator &amp; Dark Mode
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              className="rounded-xl border border-white/15 bg-white/5 p-2 hover:bg-white/10"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setToolsOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold hover:bg-white/10"
            >
              <Calculator className="h-3.5 w-3.5" /> Tools
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 font-mono text-sm font-extrabold text-[#0B1221]">
              <Clock className="h-4 w-4" />
              {formatDuration(secondsLeft)}
            </div>
            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                setFinished(true);
              }}
              className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              Finish
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <div
          className={`rounded-3xl border p-6 shadow-sm sm:p-8 ${
            darkMode ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-white"
          }`}
        >
          <span className="rounded-lg bg-indigo-50 px-3 py-1 font-mono text-xs font-extrabold text-[#2B4EFF]">
            Practice Q{idx + 1} of {SAMPLE_QUESTIONS.length}
          </span>
          <h2 className="mt-5 text-lg font-bold leading-relaxed sm:text-xl">{currentQ.text}</h2>

          <div className="mt-6 space-y-3">
            {OPTION_KEYS.map((k) => {
              const selected = answers[currentQ.id] === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAnswers((p) => ({ ...p, [currentQ.id]: k }))}
                  className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
                    selected
                      ? darkMode
                        ? "border-[#2B4EFF] bg-[#2B4EFF]/20"
                        : "border-[#2B4EFF] bg-indigo-50"
                      : darkMode
                        ? "border-slate-700 bg-slate-800"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-extrabold ${
                      selected
                        ? "bg-[#2B4EFF] text-white"
                        : darkMode
                          ? "bg-slate-700 text-slate-200"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {k}
                  </span>
                  <span className="text-sm font-semibold">{currentQ.options[k]}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/30 pt-5">
            <button
              type="button"
              onClick={() =>
                setMarked((prev) => {
                  const n = new Set(prev);
                  if (n.has(currentQ.id)) n.delete(currentQ.id);
                  else n.add(currentQ.id);
                  return n;
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                marked.has(currentQ.id)
                  ? "border-amber-400 bg-amber-50 text-amber-800"
                  : darkMode
                    ? "border-slate-700 text-slate-300"
                    : "border-slate-200 text-slate-600"
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              {marked.has(currentQ.id) ? "Marked" : "Mark for Review"}
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => setIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Prev
              </button>
              <button
                type="button"
                onClick={() =>
                  idx === SAMPLE_QUESTIONS.length - 1
                    ? setFinished(true)
                    : setIdx((i) => i + 1)
                }
                className="inline-flex items-center gap-1 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E38CC]"
              >
                {idx === SAMPLE_QUESTIONS.length - 1 ? "Submit" : "Next"}
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </main>

      <ScratchpadCalcDrawer
        examId="practice_sandbox"
        open={toolsOpen}
        darkMode={darkMode}
        onClose={() => setToolsOpen(false)}
      />
    </div>
  );
}
