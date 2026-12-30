"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CourseCountdownBanner } from "./CourseCountdownBanner";

export interface SpotlightCourseItem {
  id: string;
  courseTitle: string;
  courseCode?: string;
  subject?: string;
  teacherName?: string;
  bannerImageUrl?: string | null;
  startDate?: string | null;
  registrationStartDate?: string | null;
  registrationEndDate?: string | null;
  isLive?: boolean;
}

export function CourseSpotlightCarousel({
  courses,
  intervalMs = 5000,
}: {
  courses: SpotlightCourseItem[];
  intervalMs?: number;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = courses.length;
  const safeIndex = count > 0 ? index % count : 0;

  useEffect(() => {
    if (count <= 1 || paused) return;
    const id = window.setInterval(() => {
      setIndex((cur) => (cur + 1) % count);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [count, paused, intervalMs]);

  if (count === 0) return null;

  const current = courses[safeIndex]!;

  return (
    <div
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div key={current.id} className="transition-opacity duration-300">
        <CourseCountdownBanner
          variant="spotlight"
          courseTitle={current.courseTitle}
          courseCode={current.courseCode}
          subject={current.subject}
          teacherName={current.teacherName}
          bannerImageUrl={current.bannerImageUrl}
          startDate={current.startDate}
          registrationStartDate={current.registrationStartDate}
          registrationEndDate={current.registrationEndDate}
          isLive={current.isLive}
        />
      </div>

      {count > 1 && (
        <>
          {/* Prev / Next buttons */}
          <button
            type="button"
            onClick={() => setIndex((cur) => (cur - 1 + count) % count)}
            aria-label="Previous course announcement"
            className="absolute top-1/2 left-2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#0B1221]/80 text-white shadow-md backdrop-blur transition hover:bg-[#2B4EFF] sm:flex"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setIndex((cur) => (cur + 1) % count)}
            aria-label="Next course announcement"
            className="absolute top-1/2 right-2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#0B1221]/80 text-white shadow-md backdrop-blur transition hover:bg-[#2B4EFF] sm:flex"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {/* Compact bottom carousel bar with dots + mobile controls + slide counter */}
          <div className="flex items-center justify-center gap-3 border-b border-amber-400/20 bg-[#0B1221] px-4 py-1.5 text-[10px] font-bold text-slate-300">
            <button
              type="button"
              onClick={() => setIndex((cur) => (cur - 1 + count) % count)}
              aria-label="Previous course"
              className="rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white sm:hidden"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <div className="flex items-center gap-1.5">
              {courses.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setIndex(idx)}
                  aria-label={`Show ${c.courseTitle}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === safeIndex
                      ? "w-6 bg-amber-400"
                      : "w-1.5 bg-white/30 hover:bg-white/60"
                  }`}
                />
              ))}
            </div>

            <span className="font-mono tabular-nums text-amber-300">
              {safeIndex + 1}/{count}
            </span>

            <button
              type="button"
              onClick={() => setIndex((cur) => (cur + 1) % count)}
              aria-label="Next course"
              className="rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white sm:hidden"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
