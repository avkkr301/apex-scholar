"use client";

import { useEffect, useState } from "react";
import { Flame, Loader2 } from "lucide-react";

interface DayEntry {
  date: string;
  quiz: number;
  classes: number;
  total: number;
}

export function ConsistencyHeatmap() {
  const [entries, setEntries] = useState<DayEntry[]>([]);
  const [activeDays, setActiveDays] = useState(0);
  const [streak, setStreak] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/student/consistency", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.entries) {
          setEntries(json.entries as DayEntry[]);
          setActiveDays(Number(json.activeDays ?? 0));
          setStreak(Number(json.currentStreak ?? 0));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white p-5">
        <Loader2 className="h-5 w-5 animate-spin text-[#2B4EFF]" />
      </div>
    );
  }

  if (entries.length === 0) return null;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1221]">
            <Flame className="h-4 w-4 text-amber-500" />
            Study Consistency (Last 12 Weeks)
          </h3>
          <p className="text-[11px] text-slate-500">
            Tracks both Daily 50-Q Quiz attempts &amp; Live Class attendance
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-amber-100 px-3 py-1 font-extrabold text-amber-900 tabular-nums">
            {streak}d streak
          </span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 font-extrabold text-emerald-700 tabular-nums">
            {activeDays} active days
          </span>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto pb-1">
        <div className="grid grid-flow-col grid-rows-7 gap-1.5 min-w-max">
          {entries.map((d) => {
            const cls =
              d.total >= 2
                ? "bg-emerald-600"
                : d.total === 1
                  ? "bg-emerald-400"
                  : "bg-slate-100";
            return (
              <div
                key={d.date}
                title={`${d.date}: ${d.quiz} quiz, ${d.classes} live class`}
                className={`h-3.5 w-3.5 rounded-[4px] transition ${cls}`}
              />
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] font-semibold text-slate-500">
        <span>Less</span>
        <span className="h-2.5 w-2.5 rounded-sm bg-slate-100" />
        <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
        <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
        <span>More</span>
      </div>
    </section>
  );
}
