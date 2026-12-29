"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, Radio } from "lucide-react";

/**
 * Computes the next upcoming UTC timestamp for a recurring IST daily class schedule.
 */
export function getNextDailyOccurrenceMs(
  dailyStartTime: string,
  activeDays: number[],
  durationMinutes = 60,
  nowMs = Date.now()
): { targetMs: number; isWindowOpen: boolean } | null {
  try {
    if (!Array.isArray(activeDays) || activeDays.length === 0) return null;
    const m = /^(\d{1,2}):(\d{2})/.exec(String(dailyStartTime || "19:00").trim());
    if (!m) return null;
    const hh = m[1]!.padStart(2, "0");
    const mm = m[2]!;
    const startMins = Number(hh) * 60 + Number(mm);
    const endMins = startMins + Math.max(10, Number(durationMinutes) || 60);

    const nowDate = new Date(nowMs);
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      weekday: "short",
    }).formatToParts(nowDate);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const istKey = `${get("year")}-${get("month")}-${get("day")}`;
    const hr = Number(get("hour")) === 24 ? 0 : Number(get("hour"));
    const minsNow = hr * 60 + Number(get("minute"));
    const wdMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const todayWd = wdMap[get("weekday")] ?? nowDate.getDay();

    if (activeDays.includes(todayWd)) {
      const todayStartMs = new Date(`${istKey}T${hh}:${mm}:00+05:30`).getTime();
      if (!Number.isNaN(todayStartMs)) {
        if (minsNow >= startMins && minsNow < endMins) {
          return { targetMs: todayStartMs, isWindowOpen: true };
        }
        if (todayStartMs > nowMs) {
          return { targetMs: todayStartMs, isWindowOpen: false };
        }
      }
    }

    const istMidnightMs = new Date(`${istKey}T00:00:00+05:30`).getTime();
    if (Number.isNaN(istMidnightMs)) return null;
    for (let offset = 1; offset <= 7; offset++) {
      const wd = (todayWd + offset) % 7;
      if (activeDays.includes(wd)) {
        return {
          targetMs: istMidnightMs + offset * 86_400_000 + startMins * 60_000,
          isWindowOpen: false,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

function splitParts(diffMs: number) {
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds };
}

export function NextClassCountdown({
  targetMs,
  isLive = false,
  variant = "compact",
  label = "Next Class In",
}: {
  targetMs: number | null;
  isLive?: boolean;
  variant?: "hero" | "compact";
  label?: string;
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const init = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(id);
    };
  }, []);

  const parts = useMemo(() => {
    if (!targetMs || nowMs === null) return null;
    return splitParts(targetMs - nowMs);
  }, [targetMs, nowMs]);

  if (isLive) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-[11px] font-extrabold text-white shadow-sm">
        <Radio className="h-3.5 w-3.5 animate-pulse" /> LIVE NOW
      </span>
    );
  }

  if (!targetMs || !parts) {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
        <Clock className="h-3.5 w-3.5" /> Ready to Launch Anytime
      </span>
    );
  }

  if (variant === "hero") {
    return (
      <div className="flex flex-col items-start gap-1.5 sm:items-end">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
          {label}
        </p>
        <div className="flex items-center gap-1.5">
          {[
            { v: parts.days, l: "DAYS" },
            { v: parts.hours, l: "HRS" },
            { v: parts.minutes, l: "MIN" },
            { v: parts.seconds, l: "SEC" },
          ].map((item) => (
            <div
              key={item.l}
              className="min-w-[46px] rounded-xl border border-white/15 bg-white/10 px-2 py-1.5 text-center backdrop-blur-sm"
            >
              <p className="font-mono text-base font-extrabold leading-none tabular-nums text-white">
                {String(item.v).padStart(2, "0")}
              </p>
              <p className="mt-0.5 text-[8px] font-extrabold tracking-wider text-amber-300">
                {item.l}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-[11px] font-extrabold text-[#2B4EFF] tabular-nums">
      <Clock className="h-3 w-3 shrink-0" />
      {parts.days > 0 ? `${parts.days}d ` : ""}
      {String(parts.hours).padStart(2, "0")}h:{String(parts.minutes).padStart(2, "0")}m:
      {String(parts.seconds).padStart(2, "0")}s
    </span>
  );
}
