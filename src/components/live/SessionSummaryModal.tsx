"use client";

import { useState } from "react";
import { CheckCircle2, Clock, Download, Loader2, UserX, Users, X } from "lucide-react";

export interface SessionSummaryData {
  classTitle: string;
  roomCode: string;
  durationMinutes: number;
  totalEnrolled: number;
  present: Array<{
    userId: string;
    name: string;
    college?: string;
    joinedAt: string;
    minutesAttended: number;
  }>;
  absent: Array<{
    userId: string;
    name: string;
    college?: string;
    enrollmentNo?: string;
  }>;
}

interface SessionSummaryModalProps {
  open: boolean;
  loading: boolean;
  data: SessionSummaryData | null;
  error?: string | null;
  onClose: () => void;
  onExitRoom?: () => void;
}

export function SessionSummaryModal({
  open,
  loading,
  data,
  error = null,
  onClose,
  onExitRoom,
}: SessionSummaryModalProps) {
  const [tab, setTab] = useState<"present" | "absent">("present");

  if (!open) return null;

  const exportCsv = () => {
    if (!data) return;
    const rows: string[][] = [
      ["Status", "Name", "College", "Enrollment No", "Joined At", "Minutes Attended"],
      ...data.present.map((p) => [
        "PRESENT",
        p.name,
        p.college ?? "",
        "",
        p.joinedAt,
        String(p.minutesAttended),
      ]),
      ...data.absent.map((a) => [
        "ABSENT",
        a.name,
        a.college ?? "",
        a.enrollmentNo ?? "",
        "",
        "0",
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${data.roomCode || "class"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-white/15 bg-[#0B1221] text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">Class Ended — Attendance Summary</h3>
              <p className="text-xs text-slate-400">
                {data ? `${data.classTitle} • ${data.roomCode}` : "Compiling report..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-slate-300">
              <Loader2 className="h-6 w-6 animate-spin text-[#2B4EFF]" />
              <p className="text-xs font-semibold">Generating attendance summary...</p>
            </div>
          ) : error ? (
            <p className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-4 text-xs text-rose-200">
              {error}
            </p>
          ) : data ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
                  <Clock className="mx-auto h-4 w-4 text-indigo-400" />
                  <p className="mt-1 text-lg font-extrabold tabular-nums">
                    {data.durationMinutes}m
                  </p>
                  <p className="text-[10px] font-bold uppercase text-slate-400">Duration</p>
                </div>
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center">
                  <Users className="mx-auto h-4 w-4 text-emerald-400" />
                  <p className="mt-1 text-lg font-extrabold text-emerald-300 tabular-nums">
                    {data.present.length}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-emerald-300/80">Attended</p>
                </div>
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-center">
                  <UserX className="mx-auto h-4 w-4 text-amber-400" />
                  <p className="mt-1 text-lg font-extrabold text-amber-300 tabular-nums">
                    {data.absent.length}
                  </p>
                  <p className="text-[10px] font-bold uppercase text-amber-300/80">Absent</p>
                </div>
              </div>

              <div className="mt-4 flex gap-2 border-b border-white/10 pb-2">
                <button
                  type="button"
                  onClick={() => setTab("present")}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                    tab === "present" ? "bg-emerald-600 text-white" : "bg-white/5 text-slate-300"
                  }`}
                >
                  Present ({data.present.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab("absent")}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                    tab === "absent" ? "bg-amber-500 text-[#0B1221]" : "bg-white/5 text-slate-300"
                  }`}
                >
                  Absent ({data.absent.length})
                </button>
              </div>

              <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                {tab === "present" ? (
                  data.present.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      No students recorded attendance for this session.
                    </p>
                  ) : (
                    data.present.map((p) => (
                      <div
                        key={p.userId}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-white">{p.name}</p>
                          {p.college && (
                            <p className="truncate text-[10px] text-slate-400">{p.college}</p>
                          )}
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300 tabular-nums">
                          {p.minutesAttended} min
                        </span>
                      </div>
                    ))
                  )
                ) : data.absent.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    {data.totalEnrolled > 0
                      ? "100% attendance — no enrolled students missed this class!"
                      : "No enrolled course list linked to this standalone session."}
                  </p>
                ) : (
                  data.absent.map((a) => (
                    <div
                      key={a.userId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-amber-100">{a.name}</p>
                        {a.college && (
                          <p className="truncate text-[10px] text-amber-200/70">{a.college}</p>
                        )}
                      </div>
                      {a.enrollmentNo && (
                        <span className="shrink-0 font-mono text-[10px] font-bold text-amber-300">
                          {a.enrollmentNo}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10"
                  >
                    Stay in Room
                  </button>
                  {onExitRoom && (
                    <button
                      type="button"
                      onClick={onExitRoom}
                      className="rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
                    >
                      Back to Dashboard
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
