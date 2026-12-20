"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface CountdownTimerProps {
  targetIso: string;
  isLive?: boolean;
  variant?: "blocks" | "compact";
  tone?: "emerald" | "amber" | "rose" | "indigo";
}

function getParts(targetMs: number, nowMs: number) {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { diff, days, hours, minutes, seconds };
}

export function CountdownTimer({
  targetIso,
  isLive = false,
  variant = "blocks",
  tone = "emerald",
}: CountdownTimerProps) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const init = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(init);
      clearInterval(id);
    };
  }, []);

  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) return null;

  if (isLive) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-extrabold text-white shadow-sm">
        <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
        LIVE NOW — Exam Open!
      </span>
    );
  }

  if (nowMs === null) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 font-mono text-xs font-bold text-slate-500">
        <Clock className="h-3.5 w-3.5" /> Loading timer...
      </span>
    );
  }

  const { diff, days, hours, minutes, seconds } = getParts(targetMs, nowMs);

  if (diff <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-extrabold text-amber-800">
        <Clock className="h-3.5 w-3.5" />
        Starting Soon — Waiting for Admin to Go Live
      </span>
    );
  }

  if (variant === "compact") {
    const cls =
      tone === "rose"
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : tone === "amber"
          ? "border-amber-200 bg-amber-50 text-amber-800"
          : tone === "indigo"
            ? "border-indigo-200 bg-indigo-50 text-[#2B4EFF]"
            : "border-emerald-200 bg-emerald-50 text-emerald-700";
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-extrabold ${cls}`}
      >
        <Clock className="h-3 w-3 shrink-0" />
        {days > 0 ? `${days}d ` : ""}
        {String(hours).padStart(2, "0")}h:{String(minutes).padStart(2, "0")}m:
        {String(seconds).padStart(2, "0")}s
      </span>
    );
  }

  const boxCls =
    tone === "rose"
      ? "border-rose-200 bg-rose-50 text-rose-900"
      : tone === "amber"
        ? "border-amber-200 bg-amber-50 text-amber-900"
        : tone === "indigo"
          ? "border-indigo-200 bg-indigo-50 text-indigo-900"
          : "border-emerald-200 bg-emerald-50 text-emerald-900";

  const labelCls =
    tone === "rose"
      ? "text-rose-600"
      : tone === "amber"
        ? "text-amber-700"
        : tone === "indigo"
          ? "text-indigo-600"
          : "text-emerald-700";

  return (
    <div className="flex items-center gap-1.5">
      {[
        { v: days, l: "DAYS" },
        { v: hours, l: "HRS" },
        { v: minutes, l: "MIN" },
        { v: seconds, l: "SEC" },
      ].map((item) => (
        <div
          key={item.l}
          className={`min-w-[46px] rounded-xl border px-2 py-1.5 text-center ${boxCls}`}
        >
          <p className="font-mono text-base font-extrabold leading-none">
            {String(item.v).padStart(2, "0")}
          </p>
          <p className={`mt-0.5 text-[9px] font-extrabold tracking-wider ${labelCls}`}>
            {item.l}
          </p>
        </div>
      ))}
    </div>
  );
}
