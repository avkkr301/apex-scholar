"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Loader2,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";

interface ModuleRow {
  id: string;
  title: string;
  description: string | null;
  sortOrder: number;
  status: "UPCOMING" | "IN_PROGRESS" | "COMPLETED";
}

interface SubmissionRow {
  id: string;
  studentName: string;
  submissionUrl: string | null;
  note: string | null;
  status: string;
  teacherRemark: string | null;
  score: number | null;
  submittedAt: string;
}

interface AssignmentRow {
  id: string;
  title: string;
  instructions: string | null;
  dueDate: string | null;
  createdAt: string;
  mySubmission: SubmissionRow | null;
  submissions: SubmissionRow[];
  submissionCount: number;
}

interface DoubtRow {
  id: string;
  authorName: string;
  authorRole: string;
  question: string;
  answer: string | null;
  answeredName: string | null;
  pinned: boolean;
  createdAt: string;
}

export function CourseCurriculumModal({
  open,
  courseId,
  courseTitle,
  canManage,
  initialTab = "syllabus",
  onClose,
}: {
  open: boolean;
  courseId: string;
  courseTitle: string;
  canManage: boolean;
  initialTab?: "syllabus" | "homework" | "doubts";
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"syllabus" | "homework" | "doubts">(initialTab);
  const [loading, setLoading] = useState(true);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [completionPct, setCompletionPct] = useState(0);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [doubts, setDoubts] = useState<DoubtRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Forms
  const [modTitle, setModTitle] = useState("");
  const [modDesc, setModDesc] = useState("");
  const [hwTitle, setHwTitle] = useState("");
  const [hwInstr, setHwInstr] = useState("");
  const [hwDue, setHwDue] = useState("");
  const [submitUrls, setSubmitUrls] = useState<Record<string, string>>({});
  const [submitNotes, setSubmitNotes] = useState<Record<string, string>>({});
  const [doubtText, setDoubtText] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [remarkDrafts, setRemarkDrafts] = useState<Record<string, string>>({});
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, aRes, dRes] = await Promise.all([
        fetch(`/api/courses/${courseId}/modules`, { cache: "no-store" }),
        fetch(`/api/courses/${courseId}/assignments`, { cache: "no-store" }),
        fetch(`/api/courses/${courseId}/doubts`, { cache: "no-store" }),
      ]);
      const [mJ, aJ, dJ] = await Promise.all([
        mRes.json().catch(() => ({})),
        aRes.json().catch(() => ({})),
        dRes.json().catch(() => ({})),
      ]);
      if (mRes.ok) {
        setModules((mJ.modules ?? []) as ModuleRow[]);
        setCompletionPct(Number(mJ.completionPercent ?? 0));
      }
      if (aRes.ok) setAssignments((aJ.assignments ?? []) as AssignmentRow[]);
      if (dRes.ok) setDoubts((dJ.doubts ?? []) as DoubtRow[]);
      if (mJ.tableReady === false || aJ.tableReady === false || dJ.tableReady === false) {
        setNotice("Run the latest LMS SQL migration in Supabase to save syllabus, homework & doubts.");
      }
    } catch {
      setError("Failed to load course workspace.");
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      loadAll();
    }
  }, [open, initialTab, loadAll]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-lg font-extrabold text-[#0B1221]">
              Course Workspace — {courseTitle}
            </h3>
            <div className="mt-2 flex items-center gap-3">
              <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <span className="text-[11px] font-extrabold text-emerald-700 tabular-nums">
                {completionPct}% syllabus completed
              </span>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Workspace Tabs */}
        <div className="flex gap-2 border-b border-slate-100 bg-slate-50 px-6 py-2.5">
          {[
            { id: "syllabus" as const, label: `Syllabus (${modules.length})`, icon: BookOpenCheck },
            { id: "homework" as const, label: `Homework (${assignments.length})`, icon: ClipboardList },
            { id: "doubts" as const, label: `Q&A Doubts (${doubts.length})`, icon: MessageSquare },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  tab === t.id
                    ? "bg-[#2B4EFF] text-white shadow-sm"
                    : "bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {notice && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              {notice}
            </p>
          )}
          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}

          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-[#2B4EFF]" />
            </div>
          ) : tab === "syllabus" ? (
            <div className="space-y-4">
              {canManage && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    try {
                      const res = await fetch(`/api/courses/${courseId}/modules`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          title: modTitle,
                          description: modDesc,
                          sortOrder: modules.length + 1,
                        }),
                      });
                      if (!res.ok) {
                        const j = await res.json().catch(() => ({}));
                        setError(j.error ?? "Failed to add chapter.");
                        return;
                      }
                      setModTitle("");
                      setModDesc("");
                      await loadAll();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="grid gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 sm:grid-cols-3"
                >
                  <input
                    required
                    value={modTitle}
                    onChange={(e) => setModTitle(e.target.value)}
                    placeholder="Chapter / module title..."
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                  />
                  <input
                    value={modDesc}
                    onChange={(e) => setModDesc(e.target.value)}
                    placeholder="Topics covered (optional)..."
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Chapter
                  </button>
                </form>
              )}

              {modules.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                  No syllabus chapters added yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {modules.map((m, idx) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0B1221] text-[11px] font-extrabold text-white">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#0B1221]">{m.title}</p>
                          {m.description && (
                            <p className="mt-0.5 text-[11px] text-slate-600">{m.description}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {canManage ? (
                          <>
                            <select
                              value={m.status}
                              onChange={async (e) => {
                                await fetch(`/api/courses/${courseId}/modules`, {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ moduleId: m.id, status: e.target.value }),
                                });
                                await loadAll();
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold outline-none"
                            >
                              <option value="UPCOMING">Upcoming</option>
                              <option value="IN_PROGRESS">In Progress</option>
                              <option value="COMPLETED">Completed</option>
                            </select>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(
                                  `/api/courses/${courseId}/modules?moduleId=${encodeURIComponent(m.id)}`,
                                  { method: "DELETE" }
                                );
                                await loadAll();
                              }}
                              className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                              m.status === "COMPLETED"
                                ? "bg-emerald-100 text-emerald-800"
                                : m.status === "IN_PROGRESS"
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {m.status === "COMPLETED" ? "Completed" : m.status === "IN_PROGRESS" ? "In Progress" : "Upcoming"}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === "homework" ? (
            <div className="space-y-4">
              {canManage && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    try {
                      const res = await fetch(`/api/courses/${courseId}/assignments`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          title: hwTitle,
                          instructions: hwInstr,
                          dueDate: hwDue || null,
                        }),
                      });
                      if (!res.ok) {
                        const j = await res.json().catch(() => ({}));
                        setError(j.error ?? "Failed to post homework.");
                        return;
                      }
                      setHwTitle("");
                      setHwInstr("");
                      setHwDue("");
                      await loadAll();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/50 p-4"
                >
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      required
                      value={hwTitle}
                      onChange={(e) => setHwTitle(e.target.value)}
                      placeholder="Homework title..."
                      className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none"
                    />
                    <input
                      type="date"
                      value={hwDue}
                      onChange={(e) => setHwDue(e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={hwInstr}
                      onChange={(e) => setHwInstr(e.target.value)}
                      placeholder="Instructions / task link..."
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-[#0B1221] px-4 py-2 text-xs font-extrabold text-white"
                    >
                      Post Task
                    </button>
                  </div>
                </form>
              )}

              {assignments.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                  No homework tasks posted yet.
                </p>
              ) : (
                assignments.map((a) => (
                  <div key={a.id} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-[#0B1221]">{a.title}</p>
                        {a.instructions && (
                          <p className="mt-0.5 text-xs text-slate-600">{a.instructions}</p>
                        )}
                        <p className="mt-1 text-[10px] font-semibold text-slate-400">
                          Posted {formatDateTime(a.createdAt)}
                          {a.dueDate ? ` • Due ${new Date(a.dueDate).toLocaleDateString("en-IN")}` : ""}
                        </p>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(
                              `/api/courses/${courseId}/assignments?assignmentId=${encodeURIComponent(a.id)}`,
                              { method: "DELETE" }
                            );
                            await loadAll();
                          }}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {canManage ? (
                      <div className="space-y-2 border-t border-slate-200 pt-2.5">
                        <p className="text-[11px] font-extrabold text-slate-600">
                          Submissions ({a.submissionCount})
                        </p>
                        {a.submissions.map((s) => (
                          <div key={s.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[#0B1221]">{s.studentName}</span>
                              {s.submissionUrl && (
                                <a
                                  href={s.submissionUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-bold text-[#2B4EFF] hover:underline"
                                >
                                  Open Link <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                            {s.note && <p className="text-[11px] text-slate-600">{s.note}</p>}
                            <div className="flex flex-wrap gap-2">
                              <input
                                value={remarkDrafts[s.id] ?? s.teacherRemark ?? ""}
                                onChange={(e) =>
                                  setRemarkDrafts((p) => ({ ...p, [s.id]: e.target.value }))
                                }
                                placeholder="Add remark..."
                                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px]"
                              />
                              <input
                                type="number"
                                value={scoreDrafts[s.id] ?? (s.score ?? "")}
                                onChange={(e) =>
                                  setScoreDrafts((p) => ({ ...p, [s.id]: e.target.value }))
                                }
                                placeholder="Score"
                                className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch(`/api/courses/assignments/${a.id}/submit`, {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      submissionId: s.id,
                                      teacherRemark: remarkDrafts[s.id] ?? s.teacherRemark ?? "",
                                      score: scoreDrafts[s.id] ? Number(scoreDrafts[s.id]) : s.score,
                                    }),
                                  });
                                  await loadAll();
                                }}
                                className="rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white"
                              >
                                Save Review
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-2 border-t border-slate-200 pt-2.5">
                        {a.mySubmission ? (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
                            <p className="flex items-center gap-1 font-extrabold text-emerald-800">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Submitted {a.mySubmission.status === "REVIEWED" ? " & Reviewed" : ""}
                              {a.mySubmission.score !== null ? ` • Score: ${a.mySubmission.score}` : ""}
                            </p>
                            {a.mySubmission.teacherRemark && (
                              <p className="mt-1 text-emerald-900">
                                Teacher Remark: {a.mySubmission.teacherRemark}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <input
                              value={submitUrls[a.id] ?? ""}
                              onChange={(e) => setSubmitUrls((p) => ({ ...p, [a.id]: e.target.value }))}
                              placeholder="https://github.com/... or Drive link"
                              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                            />
                            <input
                              value={submitNotes[a.id] ?? ""}
                              onChange={(e) => setSubmitNotes((p) => ({ ...p, [a.id]: e.target.value }))}
                              placeholder="Short note..."
                              className="sm:w-40 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/courses/assignments/${a.id}/submit`, {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    submissionUrl: submitUrls[a.id] ?? "",
                                    note: submitNotes[a.id] ?? "",
                                  }),
                                });
                                await loadAll();
                              }}
                              className="rounded-xl bg-[#2B4EFF] px-4 py-1.5 text-xs font-extrabold text-white"
                            >
                              Submit
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!doubtText.trim()) return;
                  setBusy(true);
                  try {
                    const res = await fetch(`/api/courses/${courseId}/doubts`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ question: doubtText }),
                    });
                    if (res.ok) {
                      setDoubtText("");
                      await loadAll();
                    }
                  } finally {
                    setBusy(false);
                  }
                }}
                className="flex gap-2"
              >
                <input
                  required
                  value={doubtText}
                  onChange={(e) => setDoubtText(e.target.value)}
                  placeholder="Ask a doubt or post a class Q&A..."
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs outline-none focus:border-[#2B4EFF]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-extrabold text-white"
                >
                  <Send className="h-3.5 w-3.5" /> Ask
                </button>
              </form>

              {doubts.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                  No doubts posted yet. Start the discussion!
                </p>
              ) : (
                doubts.map((d) => (
                  <div
                    key={d.id}
                    className={`rounded-2xl border p-4 text-xs ${
                      d.pinned ? "border-amber-300 bg-amber-50/50" : "border-slate-200 bg-slate-50/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[#0B1221]">
                        {d.pinned && <Pin className="mr-1 inline h-3 w-3 text-amber-600" />}
                        {d.authorName}
                        <span className="ml-2 text-[10px] font-normal text-slate-400">
                          {formatDateTime(d.createdAt)}
                        </span>
                      </span>
                      {canManage && (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/courses/${courseId}/doubts`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ doubtId: d.id, pinned: !d.pinned }),
                            });
                            await loadAll();
                          }}
                          className="text-[10px] font-bold text-amber-700 hover:underline"
                        >
                          {d.pinned ? "Unpin" : "Pin"}
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 font-semibold text-slate-800">{d.question}</p>
                    {d.answer && (
                      <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                        <p className="text-[10px] font-extrabold text-emerald-800">
                          Faculty Reply ({d.answeredName ?? "Teacher"})
                        </p>
                        <p className="mt-0.5 text-emerald-950">{d.answer}</p>
                      </div>
                    )}
                    {canManage && (
                      <div className="mt-2.5 flex gap-2">
                        <input
                          value={replyDrafts[d.id] ?? d.answer ?? ""}
                          onChange={(e) =>
                            setReplyDrafts((p) => ({ ...p, [d.id]: e.target.value }))
                          }
                          placeholder="Write faculty reply..."
                          className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/courses/${courseId}/doubts`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                doubtId: d.id,
                                answer: replyDrafts[d.id] ?? "",
                              }),
                            });
                            await loadAll();
                          }}
                          className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white"
                        >
                          Reply
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
