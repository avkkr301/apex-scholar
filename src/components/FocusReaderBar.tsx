"use client";

import { useEffect, useState } from "react";
import { BookOpen, Minus, Plus } from "lucide-react";

export type ReaderTheme = "light" | "sepia" | "dark";

interface ReaderPrefs {
  scale: number; // 0 = base, -1, 1, 2
  theme: ReaderTheme;
}

const PREFS_KEY = "apex_focus_reader_v1";

export function useFocusReader() {
  const [prefs, setPrefs] = useState<ReaderPrefs>({ scale: 0, theme: "light" });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ReaderPrefs>;
        setPrefs({
          scale: Math.max(-1, Math.min(2, Number(parsed.scale ?? 0))),
          theme:
            parsed.theme === "sepia" || parsed.theme === "dark" ? parsed.theme : "light",
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const update = (next: ReaderPrefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const containerClass =
    prefs.theme === "sepia"
      ? "bg-[#FBF3E4] text-[#3B2E1E] border-[#E7D8BD]"
      : prefs.theme === "dark"
        ? "bg-[#0F172A] text-slate-100 border-slate-700"
        : "";

  const fontSizeClass =
    prefs.scale <= -1
      ? "text-[13px]"
      : prefs.scale === 1
        ? "text-[17px]"
        : prefs.scale >= 2
          ? "text-[19px]"
          : "";

  return { prefs, update, containerClass, fontSizeClass };
}

export function FocusReaderBar({
  prefs,
  onChange,
  compact = false,
}: {
  prefs: ReaderPrefs;
  onChange: (next: ReaderPrefs) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] shadow-sm ${
        compact ? "" : "w-full justify-between sm:w-auto"
      }`}
    >
      <span className="inline-flex items-center gap-1 font-extrabold text-slate-600">
        <BookOpen className="h-3.5 w-3.5 text-[#2B4EFF]" />
        <span className="hidden sm:inline">Focus Reader</span>
      </span>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange({ ...prefs, scale: Math.max(-1, prefs.scale - 1) })}
          disabled={prefs.scale <= -1}
          className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          title="Smaller text (A−)"
          aria-label="Decrease text size"
        >
          <Minus className="h-3 w-3" />
        </button>
        <span className="min-w-7 text-center font-mono text-[10px] font-bold text-slate-500">
          {prefs.scale === 0 ? "A" : prefs.scale > 0 ? `A+${prefs.scale}` : `A${prefs.scale}`}
        </span>
        <button
          type="button"
          onClick={() => onChange({ ...prefs, scale: Math.min(2, prefs.scale + 1) })}
          disabled={prefs.scale >= 2}
          className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          title="Larger text (A+)"
          aria-label="Increase text size"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>

      <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
        {(
          [
            { id: "light", label: "Light", swatch: "bg-white border-slate-300" },
            { id: "sepia", label: "Sepia", swatch: "bg-[#F5E6C8] border-[#D3BE95]" },
            { id: "dark", label: "Dark", swatch: "bg-slate-900 border-slate-700" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange({ ...prefs, theme: t.id })}
            title={`${t.label} reading mode`}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold transition ${
              prefs.theme === t.id
                ? "bg-[#2B4EFF] text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <span className={`h-2.5 w-2.5 rounded-full border ${t.swatch}`} />
            <span className="hidden md:inline">{t.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
