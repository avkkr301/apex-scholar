"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Clock, GraduationCap, Radio, Sparkles } from "lucide-react";

interface CourseCountdownProps {
  courseTitle?: string;
  courseCode?: string;
  subject?: string;
  teacherName?: string;
  bannerImageUrl?: string | null;
  startDate?: string | null;
  registrationStartDate?: string | null;
  registrationEndDate?: string | null;
  isLive?: boolean;
  variant: "spotlight" | "card";
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "TBA";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "TBA";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function splitDuration(targetMs: number, nowMs: number) {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { diff, days, hours, minutes, seconds };
}

function getNextMilestone(
  nowMs: number,
  startIso?: string | null,
  regStartIso?: string | null,
  regEndIso?: string | null,
  isLive?: boolean
): { label: string; badge: string; targetMs: number | null; tone: "emerald" | "amber" | "indigo" | "rose" } {
  if (isLive) {
    return { label: "Live Batch Active Now", badge: "LIVE NOW", targetMs: null, tone: "rose" };
  }

  const rs = regStartIso ? new Date(regStartIso).getTime() : NaN;
  const re = regEndIso ? new Date(regEndIso).getTime() : NaN;
  const cs = startIso ? new Date(startIso).getTime() : NaN;

  if (!Number.isNaN(rs) && nowMs < rs) {
    return { label: "Registration Opens In", badge: "REG. SOON", targetMs: rs, tone: "indigo" };
  }
  if (!Number.isNaN(re) && nowMs < re) {
    return { label: "Registration Closes In", badge: "REG. OPEN", targetMs: re, tone: "amber" };
  }
  if (!Number.isNaN(cs) && nowMs < cs) {
    return { label: "Course Starts In", badge: "STARTING SOON", targetMs: cs, tone: "emerald" };
  }
  return { label: "Enrollment Open — New Batch", badge: "NEW BATCH", targetMs: null, tone: "emerald" };
}

export function CourseCountdownBanner({
  courseTitle,
  courseCode,
  subject,
  teacherName,
  bannerImageUrl,
  startDate,
  registrationStartDate,
  registrationEndDate,
  isLive = false,
  variant,
}: CourseCountdownProps) {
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

  const safeNow = nowMs ?? 0;
  const milestone =
    nowMs === null
      ? { label: "Upcoming Live Course", badge: isLive ? "LIVE NOW" : "UPCOMING", targetMs: null, tone: "amber" as const }
      : getNextMilestone(safeNow, startDate, registrationStartDate, registrationEndDate, isLive);

  const parts =
    milestone.targetMs && nowMs !== null
      ? splitDuration(milestone.targetMs, safeNow)
      : null;

  if (variant === "card") {
    const pillCls =
      milestone.tone === "rose"
        ? "bg-red-100 text-red-700 border-red-200"
        : milestone.tone === "amber"
          ? "bg-amber-100 text-amber-900 border-amber-200"
          : milestone.tone === "indigo"
            ? "bg-indigo-100 text-[#2B4EFF] border-indigo-200"
            : "bg-emerald-100 text-emerald-800 border-emerald-200";

    return (
      <div className={`rounded-2xl border px-3.5 py-2 shadow-sm ${pillCls}`}>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[10px] font-extrabold uppercase tracking-wider sm:text-[11px]">
            {isLive ? (
              <Radio className="h-3.5 w-3.5 shrink-0 animate-pulse" />
            ) : (
              <Clock className="h-3.5 w-3.5 shrink-0" />
            )}
            {milestone.label}
          </span>
          {parts ? (
            <span className="whitespace-nowrap font-mono text-xs font-extrabold tabular-nums">
              {parts.days > 0 ? `${parts.days}d ` : ""}
              {String(parts.hours).padStart(2, "0")}h:
              {String(parts.minutes).padStart(2, "0")}m:
              {String(parts.seconds).padStart(2, "0")}s
            </span>
          ) : (
            <span className="whitespace-nowrap text-[11px] font-extrabold">{milestone.badge}</span>
          )}
        </div>
      </div>
    );
  }

  // Top Full-Width Highlight Spotlight Banner
  return (
    <section className="relative overflow-hidden border-b border-amber-400/30 bg-gradient-to-r from-[#0F172A] via-[#13214A] to-[#0F172A] text-white">
      <div className="pointer-events-none absolute -left-20 top-0 h-40 w-40 rounded-full bg-amber-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-40 w-40 rounded-full bg-[#2B4EFF]/30 blur-3xl" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-14 lg:flex-row lg:items-center lg:justify-between lg:px-16">
        <div className="flex min-w-0 items-center gap-4">
          {bannerImageUrl && (
            <div className="relative hidden h-16 w-28 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-[#0B1221] shadow-md sm:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bannerImageUrl}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-md"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bannerImageUrl}
                alt={courseTitle || "Upcoming course banner"}
                className="relative z-10 h-full w-full object-contain p-0.5"
              />
            </div>
          )}
          <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                milestone.tone === "rose"
                  ? "bg-red-600 text-white"
                  : "bg-amber-400 text-[#0B1221]"
              }`}
            >
              {isLive ? (
                <Radio className="h-3 w-3 animate-pulse" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              {milestone.badge}
            </span>
            {courseCode && (
              <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-200">
                {courseCode}
              </span>
            )}
            <span className="text-[11px] font-semibold text-indigo-200">
              {subject || "Upcoming Online Course"}
              {teacherName ? ` • Faculty: ${teacherName}` : ""}
            </span>
          </div>

          <p className="truncate text-base font-extrabold tracking-tight text-white sm:text-lg">
            {courseTitle}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-cyan-300" />
              Reg. Starts: <strong className="text-white">{formatShortDate(registrationStartDate)}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-amber-300" />
              Reg. Ends: <strong className="text-white">{formatShortDate(registrationEndDate)}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <GraduationCap className="h-3.5 w-3.5 text-emerald-300" />
              Course Starts: <strong className="text-white">{formatShortDate(startDate)}</strong>
            </span>
          </div>
          </div>
        </div>

        {/* Right: Live Countdown Blocks + CTA */}
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {parts && (
            <div className="flex flex-col items-start lg:items-end">
              <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                {milestone.label}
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
                    className="min-w-[44px] rounded-xl border border-white/15 bg-white/10 px-2 py-1 text-center backdrop-blur-sm"
                  >
                    <p className="font-mono text-sm font-extrabold leading-none tabular-nums text-white sm:text-base">
                      {String(item.v).padStart(2, "0")}
                    </p>
                    <p className="mt-0.5 text-[8px] font-extrabold tracking-wider text-amber-300">
                      {item.l}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <a
              href={courseCode ? `/courses/${encodeURIComponent(courseCode.toLowerCase())}` : "#courses"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
            >
              Details
            </a>
            <Link
              href="/dashboard?tab=live-classes"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-[#0B1221] shadow-md transition hover:bg-amber-300"
            >
              {isLive ? "Join Live" : "Enroll Now"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
