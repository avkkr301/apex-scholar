"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Clock,
  Eye,
  Loader2,
  Megaphone,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  StopCircle,
  X,
} from "lucide-react";
import { formatDuration } from "@/lib/format";
import type { AttemptStatus, ViolationEvent } from "@/lib/types";
import type { AdminExamRow } from "./AdminExamsTab";

interface ProctorAttemptRow {
  id: string;
  examId: string;
  userId: string;
  regNo: string;
  studentName: string;
  college: string;
  email: string;
  status: AttemptStatus;
  answeredCount: number;
  totalQuestions: number;
  markedCount: number;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  remainingSeconds: number;
  tabSwitchCount: number;
  violationCount: number;
  violations: ViolationEvent[];
}

interface AdminProctorTabProps {
  exams: AdminExamRow[];
}

export function AdminProctorTab({ exams }: AdminProctorTabProps) {
  const [selectedExamId, setSelectedExamId] = useState<string>(
    exams.find((e) => e.status === "LIVE")?.id ?? exams[0]?.id ?? ""
  );
  const [attempts, setAttempts] = useState<ProctorAttemptRow[]>([]);
  const [summary, setSummary] = useState({
    activeCount: 0,
    submittedCount: 0,
    flaggedCount: 0,
  });
  const [maxTabSwitches, setMaxTabSwitches] = useState(3);
  const [broadcastInput, setBroadcastInput] = useState("");
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [confirmEndAttempt, setConfirmEndAttempt] = useState<ProctorAttemptRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [logModal, setLogModal] = useState<ProctorAttemptRow | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadFeed = useCallback(async (examId: string) => {
    if (!examId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/proctor?examId=${encodeURIComponent(examId)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const json = await res.json();
      setAttempts(json.attempts ?? []);
      setSummary(json.summary ?? { activeCount: 0, submittedCount: 0, flaggedCount: 0 });
      setMaxTabSwitches(json.maxTabSwitches ?? 3);
      setBroadcastInput(json.broadcastMessage ?? "");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeed(selectedExamId);
  }, [selectedExamId, loadFeed]);

  useEffect(() => {
    if (!autoRefresh || !selectedExamId) return;
    const id = setInterval(() => loadFeed(selectedExamId), 10000);
    return () => clearInterval(id);
  }, [autoRefresh, selectedExamId, loadFeed]);

  const sendBroadcast = async (message: string) => {
    if (!selectedExamId) return;
    setSendingBroadcast(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/proctor", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId: selectedExamId, action: "broadcast", message }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast(json.error ?? "Failed to update live broadcast.");
        return;
      }
      setBroadcastInput(message);
      setToast(
        message.trim()
          ? "Live broadcast pushed! Active students will see it within 15 seconds."
          : "Live broadcast cleared."
      );
    } finally {
      setSendingBroadcast(false);
    }
  };

  const performAction = async (
    attemptId: string,
    payload:
      | { action: "add_time"; minutes: number }
      | { action: "reset_strikes" }
      | { action: "force_submit" },
    successText: string
  ) => {
    setBusyId(attemptId);
    setToast(null);
    try {
      const res = await fetch("/api/admin/proctor", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId, ...payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast(json.error ?? "Action failed.");
        return;
      }
      setToast(successText);
      await loadFeed(selectedExamId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="min-w-[260px] flex-1">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            <Radio className="h-3.5 w-3.5 text-emerald-500 animate-pulse" />
            Live Proctor Console
          </label>
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="w-full max-w-md rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-[#0B1221]"
          >
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.code} — {ex.title} [{ex.status}]
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#2B4EFF]"
            />
            Auto-refresh (10s)
          </label>
          <button
            type="button"
            disabled={loading}
            onClick={() => loadFeed(selectedExamId)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Syncing..." : "Refresh Now"}
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Live Exam Broadcast Bar */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-2 text-xs font-extrabold text-amber-900">
          <Megaphone className="h-4 w-4 text-amber-600" />
          Live Broadcast to Active Students (Appears inside Fullscreen Exam)
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={broadcastInput}
            maxLength={240}
            onChange={(e) => setBroadcastInput(e.target.value)}
            placeholder="e.g. Correction in Q4: disregard Option C. +2 min added."
            className="min-w-[240px] flex-1 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs outline-none focus:border-amber-500"
          />
          <button
            type="button"
            disabled={sendingBroadcast || !selectedExamId}
            onClick={() => sendBroadcast(broadcastInput)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-amber-600 disabled:opacity-50"
          >
            {sendingBroadcast ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Broadcast
          </button>
          {broadcastInput && (
            <button
              type="button"
              disabled={sendingBroadcast}
              onClick={() => sendBroadcast("")}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Active Right Now
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-800">
            {summary.activeCount}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
            Flagged Strikes
          </p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700">
            {summary.flaggedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Submitted / Ended
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#0B1221]">
            {summary.submittedCount}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3">Time Left</th>
                <th className="px-4 py-3">Strikes / Logs</th>
                <th className="px-4 py-3 text-right">Proctor Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attempts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No active or submitted attempts yet for this exam.
                  </td>
                </tr>
              ) : (
                attempts.map((a) => {
                  const isActive = a.status === "IN_PROGRESS";
                  const busy = busyId === a.id;
                  return (
                    <tr key={a.id} className={isActive ? "bg-emerald-50/20" : "hover:bg-slate-50"}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#0B1221]">{a.studentName}</p>
                        <p className="font-mono text-[11px] text-[#2B4EFF]">
                          {a.regNo} <span className="font-sans text-slate-500">• {a.college}</span>
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            IN PROGRESS
                          </span>
                        ) : (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              a.status === "AUTO_SUBMITTED_CHEAT"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {a.status.replaceAll("_", " ")}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-700">
                        {a.answeredCount} / {a.totalQuestions}
                        {a.markedCount > 0 && (
                          <span className="ml-1 text-[10px] text-amber-600">
                            ({a.markedCount} marked)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold">
                        {isActive ? (
                          <span
                            className={`inline-flex items-center gap-1 ${
                              a.remainingSeconds <= 120 ? "text-rose-600" : "text-[#0B1221]"
                            }`}
                          >
                            <Clock className="h-3.5 w-3.5" />
                            {formatDuration(a.remainingSeconds)}
                          </span>
                        ) : (
                          <span className="text-slate-400">Ended</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {a.tabSwitchCount > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                              <AlertTriangle className="h-3 w-3" />
                              {a.tabSwitchCount}/{maxTabSwitches}
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                              Clean
                            </span>
                          )}
                          {a.violationCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setLogModal(a)}
                              className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
                            >
                              <Eye className="h-3 w-3" /> {a.violationCount} logs
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {isActive && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  performAction(
                                    a.id,
                                    { action: "add_time", minutes: 5 },
                                    `Granted +5 minutes to ${a.studentName} (${a.regNo}).`
                                  )
                                }
                                className="inline-flex items-center gap-0.5 rounded-lg bg-indigo-50 px-2 py-1 text-[11px] font-bold text-[#2B4EFF] hover:bg-indigo-100 disabled:opacity-50"
                                title="Grant 5 extra minutes"
                              >
                                <Plus className="h-3 w-3" /> 5m
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmEndAttempt(a)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                {busy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <StopCircle className="h-3 w-3" />
                                )}
                                End
                              </button>
                            </>
                          )}
                          {a.tabSwitchCount > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                performAction(
                                  a.id,
                                  { action: "reset_strikes" },
                                  `Reset strikes to 0 for ${a.studentName}.`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              title="Reset violation strikes"
                            >
                              <RotateCcw className="h-3 w-3" /> Reset
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {confirmEndAttempt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-2xl">
            <ShieldAlert className="mx-auto h-11 w-11 text-rose-600" />
            <h3 className="mt-3 text-lg font-extrabold text-[#0B1221]">
              Force-Submit Active Exam?
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              This will immediately end the session for{" "}
              <strong>{confirmEndAttempt.studentName}</strong> ({confirmEndAttempt.regNo}).
              Their saved answers will be graded as-is.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmEndAttempt(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === confirmEndAttempt.id}
                onClick={async () => {
                  const target = confirmEndAttempt;
                  setConfirmEndAttempt(null);
                  await performAction(
                    target.id,
                    { action: "force_submit" },
                    `Force-submitted ${target.studentName}'s exam.`
                  );
                }}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Yes, Force Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {logModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-rose-600" />
                <div>
                  <h3 className="text-base font-extrabold text-[#0B1221]">
                    Violation Log — {logModal.studentName}
                  </h3>
                  <p className="font-mono text-[11px] text-slate-500">{logModal.regNo}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLogModal(null)}
                className="rounded-xl bg-slate-100 p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {logModal.violations.map((v, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
                >
                  <div className="flex justify-between font-mono text-[10px] font-bold text-rose-700">
                    <span>{v.type}</span>
                    <span>{new Date(v.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <p className="mt-0.5">{v.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
