"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Languages,
  RotateCcw,
  Shuffle,
  Target,
  XCircle,
} from "lucide-react";
import type { ExamResult, OptionKey, QuestionReviewItem } from "@/lib/types";

interface RetryResult extends ExamResult {
  examCode: string;
  examTitle: string;
}

interface WeakQuestion extends QuestionReviewItem {
  examCode: string;
  examTitle: string;
  examId: string;
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

export function RetryWrongQuiz({ results }: { results: RetryResult[] }) {
  const [filterMode, setFilterMode] = useState<"ALL" | "WRONG" | "SKIPPED">("ALL");
  const [examFilter, setExamFilter] = useState<string>("ALL");
  const [active, setActive] = useState(false);
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [deck, setDeck] = useState<WeakQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [picks, setPicks] = useState<Record<string, OptionKey>>({});

  const allWeak = useMemo(() => {
    const seen = new Set<string>();
    const list: WeakQuestion[] = [];
    for (const r of results) {
      for (const q of r.breakdown ?? []) {
        if (q.isCorrect) continue;
        const uniqueKey = `${r.examId}:${q.questionId}`;
        if (seen.has(uniqueKey)) continue;
        seen.add(uniqueKey);
        list.push({
          ...q,
          examCode: r.examCode,
          examTitle: r.examTitle,
          examId: r.examId,
        });
      }
    }
    return list;
  }, [results]);

  const wrongCount = allWeak.filter((q) => !q.isUnanswered).length;
  const skippedCount = allWeak.filter((q) => q.isUnanswered).length;

  const filteredPool = useMemo(() => {
    return allWeak.filter((q) => {
      if (examFilter !== "ALL" && q.examId !== examFilter) return false;
      if (filterMode === "WRONG" && q.isUnanswered) return false;
      if (filterMode === "SKIPPED" && !q.isUnanswered) return false;
      return true;
    });
  }, [allWeak, examFilter, filterMode]);

  if (allWeak.length === 0) return null;

  const startSession = (shouldShuffle = false) => {
    const list = [...filteredPool];
    if (shouldShuffle) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
    }
    setDeck(list);
    setIdx(0);
    setPicks({});
    setActive(true);
  };

  const current = deck[idx];
  const currentKey = current ? `${current.examId}:${current.questionId}` : "";
  const selected = currentKey ? picks[currentKey] : undefined;
  const hasBilingual = deck.some((q) =>
    Boolean(q.textHi || q.explanationHi || (q.optionsHi && Object.keys(q.optionsHi).length > 0))
  );

  const answeredCount = deck.filter((q) => Boolean(picks[`${q.examId}:${q.questionId}`])).length;
  const masteredCount = deck.filter(
    (q) => picks[`${q.examId}:${q.questionId}`] === q.correctOption
  ).length;

  return (
    <section className="rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-white p-5 shadow-sm sm:p-6">
      {!active ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B1221]">
                <Target className="h-5 w-5 text-[#2B4EFF]" />
                Retry Wrong &amp; Skipped Questions
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Turn past mistakes into mastery — practice all{" "}
                <strong>{allWeak.length}</strong> question{allWeak.length === 1 ? "" : "s"} you got
                wrong or skipped across published exams with instant explanations.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold">
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-700">
                {wrongCount} Wrong
              </span>
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-slate-700">
                {skippedCount} Skipped
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "ALL", label: `All (${allWeak.length})` },
                { id: "WRONG", label: `Wrong (${wrongCount})` },
                { id: "SKIPPED", label: `Skipped (${skippedCount})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  filterMode === f.id
                    ? "bg-[#0B1221] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {f.label}
              </button>
            ))}
            <select
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1221]"
            >
              <option value="ALL">All Exams</option>
              {results.map((r) => (
                <option key={r.examId} value={r.examId}>
                  {r.examCode} — {r.examTitle}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={filteredPool.length === 0}
              onClick={() => startSession(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#1E38CC] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Practice {filteredPool.length} Question{filteredPool.length === 1 ? "" : "s"}
            </button>
            <button
              type="button"
              disabled={filteredPool.length < 2}
              onClick={() => startSession(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-50 disabled:opacity-50"
            >
              <Shuffle className="h-3.5 w-3.5" /> Shuffle &amp; Practice
            </button>
          </div>
        </div>
      ) : current ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-lg bg-indigo-100 px-2.5 py-1 font-mono font-extrabold text-[#2B4EFF]">
                {idx + 1} / {deck.length}
              </span>
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600">
                {current.examCode}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  current.isUnanswered
                    ? "bg-slate-200 text-slate-700"
                    : "bg-rose-100 text-rose-700"
                }`}
              >
                {current.isUnanswered ? "Previously Skipped" : "Previously Wrong"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-emerald-700">
                Mastered: {masteredCount}/{answeredCount}
              </span>
              {hasBilingual && (
                <div className="inline-flex rounded-lg border border-amber-300 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setLang("en")}
                    className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${
                      lang === "en" ? "bg-[#0B1221] text-white" : "text-slate-600"
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang("hi")}
                    className={`inline-flex items-center gap-0.5 rounded px-2 py-0.5 text-[10px] font-extrabold ${
                      lang === "hi" ? "bg-amber-500 text-white" : "text-slate-600"
                    }`}
                  >
                    <Languages className="h-3 w-3" /> हिंदी
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => setActive(false)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
              >
                Exit
              </button>
            </div>
          </div>

          <p className="text-sm font-extrabold leading-relaxed text-[#0B1221] sm:text-base">
            {lang === "hi" && current.textHi ? current.textHi : current.text}
          </p>

          {current.imageUrl && (
            <div className="inline-block rounded-2xl border border-slate-200 bg-slate-50 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={current.imageUrl}
                alt="Question diagram"
                className="max-h-52 rounded-xl object-contain"
              />
            </div>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2">
            {OPTION_KEYS.map((key) => {
              const isPicked = selected === key;
              const isCorrect = current.correctOption === key;
              let cls =
                "border-slate-200 bg-white text-slate-800 hover:border-[#2B4EFF] hover:bg-indigo-50/40";
              if (selected) {
                if (isCorrect) {
                  cls = "border-emerald-400 bg-emerald-50 text-emerald-950 font-bold";
                } else if (isPicked) {
                  cls = "border-rose-400 bg-rose-50 text-rose-900 font-bold";
                } else {
                  cls = "border-slate-200 bg-slate-50 text-slate-500";
                }
              }
              return (
                <button
                  key={key}
                  type="button"
                  disabled={Boolean(selected)}
                  onClick={() =>
                    setPicks((prev) => ({ ...prev, [currentKey]: key }))
                  }
                  className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-left text-xs transition sm:text-sm ${cls}`}
                >
                  <span>
                    <strong className="mr-2 font-mono">{key}.</strong>
                    {lang === "hi" && current.optionsHi?.[key]
                      ? current.optionsHi[key]
                      : current.options[key]}
                  </span>
                  {selected && isCorrect && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  )}
                  {selected && isPicked && !isCorrect && (
                    <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  )}
                </button>
              );
            })}
          </div>

          {selected && (current.explanation || current.explanationHi) && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5 text-xs leading-relaxed text-slate-700">
              <strong className="text-[#0B1221]">
                {lang === "hi" && current.explanationHi ? "व्याख्या:" : "Explanation:"}
              </strong>{" "}
              {lang === "hi" && current.explanationHi
                ? current.explanationHi
                : current.explanation}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            {idx < deck.length - 1 ? (
              <button
                type="button"
                onClick={() => setIdx((i) => Math.min(deck.length - 1, i + 1))}
                className="inline-flex items-center gap-1 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startSession(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Practice Again
              </button>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
