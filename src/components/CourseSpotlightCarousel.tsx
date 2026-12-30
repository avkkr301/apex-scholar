"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  intervalMs = 5500,
}: {
  courses: SpotlightCourseItem[];
  intervalMs?: number;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tickKey, setTickKey] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const count = courses.length;
  const safeIndex = count > 0 ? ((index % count) + count) % count : 0;

  const goTo = useCallback(
    (next: number) => {
      if (count <= 1) return;
      setIndex(((next % count) + count) % count);
      setTickKey((k) => k + 1);
    },
    [count]
  );

  const nextSlide = useCallback(() => goTo(safeIndex + 1), [goTo, safeIndex]);
  const prevSlide = useCallback(() => goTo(safeIndex - 1), [goTo, safeIndex]);

  useEffect(() => {
    if (count <= 1 || paused) return;
    const id = window.setInterval(() => {
      setIndex((cur) => (cur + 1) % count);
      setTickKey((k) => k + 1);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [count, paused, intervalMs, tickKey]);

  if (count === 0) return null;

  return (
    <div
      className="relative overflow-hidden bg-[#0F172A]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        const startX = touchStartX.current;
        const endX = e.changedTouches[0]?.clientX ?? null;
        touchStartX.current = null;
        setPaused(false);
        if (startX === null || endX === null) return;
        const delta = startX - endX;
        if (Math.abs(delta) > 45) {
          if (delta > 0) nextSlide();
          else prevSlide();
        }
      }}
      aria-roledescription="carousel"
      aria-label="Upcoming live courses spotlight"
    >
      {/* Inline keyframes for the smooth auto-advance progress bar */}
      {count > 1 && (
        <style>{`
          @keyframes apexCarouselProgress {
            from { transform: scaleX(0); }
            to { transform: scaleX(1); }
          }
        `}</style>
      )}

      {/* Smooth Horizontal Sliding Track */}
      <div
        className="flex will-change-transform transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ transform: `translate3d(-${safeIndex * 100}%, 0, 0)` }}
      >
        {courses.map((course, idx) => (
          <div
            key={course.id}
            className="w-full min-w-full shrink-0"
            aria-hidden={idx !== safeIndex}
          >
            <CourseCountdownBanner
              variant="spotlight"
              courseTitle={course.courseTitle}
              courseCode={course.courseCode}
              subject={course.subject}
              teacherName={course.teacherName}
              bannerImageUrl={course.bannerImageUrl}
              startDate={course.startDate}
              registrationStartDate={course.registrationStartDate}
              registrationEndDate={course.registrationEndDate}
              isLive={course.isLive}
            />
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          {/* Desktop Floating Arrows */}
          <button
            type="button"
            onClick={prevSlide}
            aria-label="Previous course announcement"
            className="absolute top-1/2 left-2.5 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#060B18]/75 text-white shadow-lg backdrop-blur-md transition duration-200 hover:scale-105 hover:border-amber-400/60 hover:bg-[#2B4EFF] sm:flex"
          >
            <ChevronLeft className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            onClick={nextSlide}
            aria-label="Next course announcement"
            className="absolute top-1/2 right-2.5 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#060B18]/75 text-white shadow-lg backdrop-blur-md transition duration-200 hover:scale-105 hover:border-amber-400/60 hover:bg-[#2B4EFF] sm:flex"
          >
            <ChevronRight className="h-4.5 w-4.5" />
          </button>

          {/* Animated Progress Bar */}
          <div className="h-[2px] w-full overflow-hidden bg-white/10">
            <div
              key={tickKey}
              className="h-full w-full origin-left bg-gradient-to-r from-amber-400 via-yellow-300 to-[#2B4EFF]"
              style={{
                animation: `apexCarouselProgress ${intervalMs}ms linear forwards`,
                animationPlayState: paused ? "paused" : "running",
              }}
            />
          </div>

          {/* Sleek Controls Strip (Dots + Counter + Mobile Arrows) */}
          <div className="flex items-center justify-center gap-3 border-b border-amber-400/20 bg-[#0B1221]/95 px-4 py-1.5 text-[10px] font-bold text-slate-300">
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous course"
              className="rounded-md p-1 text-slate-300 transition hover:bg-white/10 hover:text-white sm:hidden"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <div className="flex items-center gap-1.5">
              {courses.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => goTo(idx)}
                  aria-label={`Show ${c.courseTitle}`}
                  aria-current={idx === safeIndex ? "true" : undefined}
                  className={`h-1.5 rounded-full transition-all duration-300 ease-out ${
                    idx === safeIndex
                      ? "w-7 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]"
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
              onClick={nextSlide}
              aria-label="Next course"
              className="rounded-md p-1 text-slate-300 transition hover:bg-white/10 hover:text-white sm:hidden"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
