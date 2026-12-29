"use client";

import { useEffect } from "react";
import { AlertTriangle, Loader2, Radio, ShieldCheck, Square, Users, X } from "lucide-react";

interface EndClassConfirmModalProps {
  open: boolean;
  title: string;
  roomCode?: string;
  onlineCount?: number;
  loading?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function EndClassConfirmModal({
  open,
  title,
  roomCode,
  onlineCount,
  loading = false,
  error = null,
  onCancel,
  onConfirm,
}: EndClassConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="end-live-class-modal-title"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-3xl border border-red-500/30 bg-[#0B1221] text-white shadow-2xl shadow-red-950/50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-red-600 via-rose-500 to-amber-500" />

        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/15 text-red-400">
                <Square className="h-5 w-5 fill-current" />
              </div>
              <div className="min-w-0">
                <h3
                  id="end-live-class-modal-title"
                  className="text-lg font-extrabold tracking-tight text-white"
                >
                  End Live Class?
                </h3>
                <p className="mt-0.5 truncate text-xs font-semibold text-slate-400">{title}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              className="rounded-xl p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
              aria-label="Close dialog"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-white/10 bg-white/5 p-3.5">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {onlineCount !== undefined ? "Connected Students" : "Action"}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-base font-extrabold text-white tabular-nums">
                <Users className="h-4 w-4 text-emerald-400" />
                {onlineCount !== undefined ? `${onlineCount} online` : "Stop Session"}
              </p>
            </div>
            <div className="border-l border-white/10 pl-3">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Session Status
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-2.5 py-0.5 text-xs font-extrabold text-red-300">
                <Radio className="h-3 w-3 animate-pulse" />
                LIVE{roomCode ? ` • ${roomCode}` : ""}
              </p>
            </div>
          </div>

          <ul className="mt-4 space-y-2 rounded-2xl border border-amber-400/20 bg-amber-500/10 p-3.5 text-xs text-amber-100">
            <li className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span>The live stream stops immediately for all connected students.</span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span>
                Daily auto-start will <strong>NOT</strong> reopen this class again today. You can
                manually restart anytime.
              </span>
            </li>
          </ul>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
            >
              Keep Class Live
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onConfirm}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-red-600/30 transition hover:bg-red-700 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Ending Class...
                </>
              ) : (
                <>
                  <Square className="h-3 w-3 fill-current" /> Yes, End Class Now
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
