"use client";

interface ExamWatermarkProps {
  regNo: string;
  studentName: string;
  darkMode?: boolean;
}

/**
 * Light diagonal watermark rendered over the exam canvas to deter
 * phone photos / screen-sharing leaks and keep copies traceable.
 */
export function ExamWatermark({ regNo, studentName, darkMode = false }: ExamWatermarkProps) {
  const label = `${regNo} • ${studentName.slice(0, 22)}`;
  const items = Array.from({ length: 18 }, (_, i) => i);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none"
    >
      <div className="grid h-full w-full grid-cols-2 gap-8 sm:grid-cols-3 p-6">
        {items.map((idx) => (
          <div key={idx} className="flex items-center justify-center">
            <span
              className={`-rotate-24 whitespace-nowrap font-mono text-[11px] font-bold tracking-wider sm:text-xs ${
                darkMode ? "text-white/[0.06]" : "text-[#0B1221]/[0.055]"
              }`}
            >
              {label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
