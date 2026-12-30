"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Flame, Loader2, Video, Zap } from "lucide-react";

interface DayEntry {
  date: string;
  day: number;
  quiz: number;
  classes: number;
  total: number;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function ConsistencyHeatmap() {
  const [monthLabel, setMonthLabel] = useState("");
  const [leadingBlanks, setLeadingBlanks] = useState(0);
  const [todayDay, setTodayDay] = useState(0);
  const [entries, setEntries] = useState<DayEntry[]>([]);
  const [activeDays, setActiveDays] = useState(0);
  const [totalQuizzes, setTotalQuizzes] = useState(0);
  const [totalClasses, setTotalClasses] = useState(0);
  const [streak, setStreak] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/student/consistency", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.entries) {
          setMonthLabel(String(json.monthLabel ?? "This Month"));
          setLeadingBlanks(Number(json.leadingBlanks ?? 0));
          setTodayDay(Number(json.todayDay ?? 0));
          setEntries(json.entries as DayEntry[]);
          setActiveDays(Number(json.activeDays ?? 0));
          setTotalQuizzes(Number(json.totalQuizzes ?? 0));
          setTotalClasses(Number(json.totalClasses ?? 0));
          setStreak(Number(json.currentStreak ?? 0));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white p-6">
        <Loader2 className="h-5 w-5 animate-spin text-[#2B4EFF]" />
      </div>
    );
  }

  if (entries.length === 0) return null;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0B1221]">
            <CalendarDays className="h-4.5 w-4.5 text-[#2B4EFF]" />
            Study Consistency — {monthLabel}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Current month activity from Daily 50-Q Quizzes &amp; Live Class attendance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-amber-900 tabular-nums">
            <Flame className="h-3.5 w-3.5 text-amber-600" />
            {streak}d streak
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-emerald-700 tabular-nums">
            {activeDays} active day{activeDays === 1 ? "" : "s"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-[#2B4EFF] tabular-nums">
            <Zap className="h-3.5 w-3.5" />
            {totalQuizzes} quiz{totalQuizzes === 1 ? "" : "zes"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-sky-700 tabular-nums">
            <Video className="h-3.5 w-3.5" />
            {totalClasses} class{totalClasses === 1 ? "" : "es"}
          </span>
        </div>
      </div>

      {/* Month Calendar Grid */}
      <div className="mt-5">
        <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          {WEEKDAYS.map((day) => (
            <div key={day}>{day}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <div key={`blank-${i}`} className="h-10 sm:h-11" aria-hidden="true" />
          ))}

          {entries.map((d) => {
            const isToday = d.day === todayDay;
            const isFuture = todayDay > 0 && d.day > todayDay;
            const toneCls = isFuture
              ? "border-dashed border-slate-200 bg-slate-50/50 text-slate-300"
              : d.total >= 2
                ? "border-emerald-600 bg-emerald-600 text-white"
                : d.total === 1
                  ? "border-emerald-400 bg-emerald-100 text-emerald-900"
                  : "border-slate-200 bg-slate-50 text-slate-600";

            return (
              <div
                key={d.date}
                title={`${d.date}: ${d.quiz} daily quiz, ${d.classes} live class`}
                className={`flex h-10 flex-col items-center justify-center rounded-xl border text-xs font-extrabold tabular-nums transition sm:h-11 ${toneCls} ${
                  isToday ? "ring-2 ring-[#2B4EFF] ring-offset-1" : ""
                }`}
              >
                <span className="leading-none">{d.day}</span>
                {d.total > 0 && !isFuture && (
                  <span
                    className={`mt-1 text-[9px] font-bold leading-none ${
                      d.total >= 2 ? "text-emerald-100" : "text-emerald-700"
                    }`}
                  >
                    {d.total}✓
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-500">
        <span>Blue ring highlights today ({monthLabel}).</span>
        <div className="flex items-center gap-1.5">
          <span>None</span>
          <span className="h-2.5 w-2.5 rounded-sm border border-slate-200 bg-slate-50" />
          <span className="h-2.5 w-2.5 rounded-sm border border-emerald-400 bg-emerald-100" />
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
          <span>2+ activities</span>
        </div>
      </div>
    </section>
  );
}
