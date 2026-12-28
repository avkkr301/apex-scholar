"use client";

import { useState } from "react";
import { Edit3, Loader2, Plus, Trash2, Trophy, X } from "lucide-react";
import { formatDateTime, formatINR, getExamStatusMeta } from "@/lib/format";
import {
  DEFAULT_PRIZE_TIERS,
  buildPrizeSummary,
  getPrizeStats,
  normalizePrizeTiers,
} from "@/lib/prizes";
import { PrizeTiersEditor } from "./PrizeTiersEditor";
import type { Exam, ExamStatus, PrizeTier } from "@/lib/types";

export interface AdminExamRow extends Exam {
  questionCount: number;
  totalMarks: number;
  marksPerQuestion?: number | null;
  hasMixedMarks?: boolean;
  registrationCount: number;
  approvedCount: number;
  pendingCount: number;
  submittedCount: number;
  generatedResultCount: number;
}

interface AdminExamsTabProps {
  exams: AdminExamRow[];
  onChanged: () => void;
  onOpenQuestions: (examId: string) => void;
  onOpenResults: (examId: string) => void;
}

function toDatetimeLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminExamsTab({
  exams,
  onChanged,
  onOpenQuestions,
  onOpenResults,
}: AdminExamsTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyExamId, setBusyExamId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminExamRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    code: "",
    title: "",
    category: "Aptitude & Reasoning",
    description: "",
    examDate: toDatetimeLocal(new Date(Date.now() + 3 * 86400000).toISOString()),
    durationMinutes: 30,
    fee: 199,
    prizeAmount: 5000,
    prizeDetails: buildPrizeSummary(DEFAULT_PRIZE_TIERS, 5000),
    prizeTiers: DEFAULT_PRIZE_TIERS.map((t) => ({ ...t })) as PrizeTier[],
    negativeMarks: 0.25,
    marksPerQuestion: 1,
    applyMarksToAll: true,
    passingPercentage: 40,
    maxTabSwitches: 3,
    plannedQuestions: "",
    plannedMarks: "",
    shuffleQuestions: false,
    copyFromExamId: "",
    instructionsText:
      "Fullscreen mode is compulsory.\nSwitching tabs or opening AI/Google triggers immediate strikes.\nNo copy/paste or DevTools allowed.",
    status: "UPCOMING" as ExamStatus,
    featured: true,
    visibleOnLanding: true,
  });

  const openCreate = () => {
    setEditingId(null);
    setError(null);
    setForm({
      code: "",
      title: "",
      category: "Aptitude & Reasoning",
      description: "",
      examDate: toDatetimeLocal(new Date(Date.now() + 3 * 86400000).toISOString()),
      durationMinutes: 30,
      fee: 199,
      prizeAmount: 5000,
      prizeDetails: buildPrizeSummary(DEFAULT_PRIZE_TIERS, 5000),
      prizeTiers: DEFAULT_PRIZE_TIERS.map((t) => ({ ...t })),
      negativeMarks: 0.25,
      marksPerQuestion: 1,
      applyMarksToAll: true,
      passingPercentage: 40,
      maxTabSwitches: 3,
      plannedQuestions: "",
      plannedMarks: "",
      shuffleQuestions: false,
      copyFromExamId: "",
      instructionsText:
        "Fullscreen mode is compulsory.\nSwitching tabs or opening AI/Google triggers immediate strikes.\nNo copy/paste or DevTools allowed.",
      status: "UPCOMING",
      featured: true,
      visibleOnLanding: true,
    });
    setModalOpen(true);
  };

  const openEdit = (exam: AdminExamRow) => {
    setEditingId(exam.id);
    setError(null);
    setForm({
      code: exam.code,
      title: exam.title,
      category: exam.category,
      description: exam.description,
      examDate: toDatetimeLocal(exam.examDate),
      durationMinutes: exam.durationMinutes,
      fee: exam.fee,
      prizeAmount: exam.prizeAmount,
      prizeDetails: exam.prizeDetails,
      prizeTiers: normalizePrizeTiers(exam.prizeTiers, exam.prizeAmount),
      negativeMarks: exam.negativeMarks,
      marksPerQuestion:
        exam.marksPerQuestion && exam.marksPerQuestion > 0 ? exam.marksPerQuestion : 1,
      applyMarksToAll: true,
      passingPercentage: exam.passingPercentage,
      maxTabSwitches: exam.maxTabSwitches,
      plannedQuestions:
        exam.plannedQuestions !== null && exam.plannedQuestions !== undefined
          ? String(exam.plannedQuestions)
          : "",
      plannedMarks:
        exam.plannedMarks !== null && exam.plannedMarks !== undefined
          ? String(exam.plannedMarks)
          : "",
      shuffleQuestions: exam.shuffleQuestions,
      copyFromExamId: "",
      instructionsText: exam.instructions.join("\n"),
      status: exam.status,
      featured: exam.featured,
      visibleOnLanding: exam.visibleOnLanding,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        code: form.code.trim(),
        title: form.title.trim(),
        category: form.category.trim(),
        description: form.description.trim(),
        examDate: new Date(form.examDate).toISOString(),
        durationMinutes: Number(form.durationMinutes),
        fee: Number(form.fee),
        prizeAmount: getPrizeStats(form.prizeTiers, Number(form.prizeAmount)).rankOnePrize,
        prizeDetails:
          form.prizeDetails.trim() ||
          buildPrizeSummary(form.prizeTiers, Number(form.prizeAmount)),
        prizeTiers: normalizePrizeTiers(form.prizeTiers, Number(form.prizeAmount)),
        negativeMarks: Number(form.negativeMarks),
        marksPerQuestion: Number(form.marksPerQuestion) > 0 ? Number(form.marksPerQuestion) : 1,
        applyMarksToAll: editingId ? form.applyMarksToAll : true,
        passingPercentage: Number(form.passingPercentage),
        maxTabSwitches: Number(form.maxTabSwitches),
        plannedQuestions:
          form.plannedQuestions.trim() !== "" ? Number(form.plannedQuestions) : null,
        plannedMarks: form.plannedMarks.trim() !== "" ? Number(form.plannedMarks) : null,
        shuffleQuestions: form.shuffleQuestions,
        instructions: form.instructionsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .filter((line) =>
            Number(form.negativeMarks) > 0 ? !/no\s+negative\s+mark/i.test(line) : true
          ),
        status: form.status,
        featured: form.featured,
        visibleOnLanding: form.visibleOnLanding,
        ...(editingId ? {} : { copyFromExamId: form.copyFromExamId || null }),
      };

      const res = await fetch(
        editingId ? `/api/admin/exams/${editingId}` : "/api/admin/exams",
        {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to save exam.");
        return;
      }
      setModalOpen(false);
      onChanged();
    } catch {
      setError("Network error while saving exam.");
    } finally {
      setSaving(false);
    }
  };

  const quickStatusChange = async (examId: string, status: ExamStatus) => {
    setBusyExamId(examId);
    try {
      await fetch(`/api/admin/exams/${examId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      onChanged();
    } finally {
      setBusyExamId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const examId = deleteTarget.id;
    setBusyExamId(examId);
    try {
      await fetch(`/api/admin/exams/${examId}`, { method: "DELETE" });
      setDeleteTarget(null);
      onChanged();
    } finally {
      setBusyExamId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#0B1221]">Exams Management</h2>
          <p className="text-xs text-slate-500">
            Control exam dates, fees, durations, ₹10,000 topper prize, anti-cheat strikes, and live status.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1E38CC]"
        >
          <Plus className="h-4 w-4" /> Create New Exam
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {exams.map((exam) => {
          const meta = getExamStatusMeta(exam.status);
          return (
            <div
              key={exam.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-[#2B4EFF]">
                      {exam.code}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${meta.bg} ${meta.text} ${meta.border}`}
                    >
                      {meta.label}
                    </span>
                    {exam.resultsPublished && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Results Published
                      </span>
                    )}
                  </div>
                  <select
                    disabled={busyExamId === exam.id}
                    value={exam.status}
                    onChange={(e) => quickStatusChange(exam.id, e.target.value as ExamStatus)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 disabled:opacity-50"
                    aria-label="Change exam status"
                  >
                    <option value="UPCOMING">UPCOMING</option>
                    <option value="LIVE">LIVE</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>

                <h3 className="mt-2 text-base font-extrabold text-[#0B1221]">{exam.title}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {formatDateTime(exam.examDate)} • {exam.durationMinutes} min • Fee:{" "}
                  <strong>{formatINR(exam.fee)}</strong>
                </p>

                <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-amber-700">
                    <Trophy className="h-3 w-3" />{" "}
                    {(() => {
                      const ps = getPrizeStats(exam.prizeTiers, exam.prizeAmount);
                      return ps.hasMultipleWinners
                        ? `1st: ${formatINR(ps.rankOnePrize)} • ${ps.totalWinners} Winners • Pool ${formatINR(ps.totalPool)}`
                        : `Prize: ${formatINR(exam.prizeAmount)}`;
                    })()}
                  </span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-700">
                    Uploaded: {exam.questionCount}
                    {exam.plannedQuestions && exam.plannedQuestions > 0
                      ? ` / ${exam.plannedQuestions}`
                      : ""}{" "}
                    Qs
                  </span>
                  <span className="rounded-lg bg-indigo-50 px-2 py-1 text-[#2B4EFF]">
                    {exam.questionCount === 0
                      ? "Marks/Q: Not set"
                      : exam.hasMixedMarks
                        ? `Mixed marks (${exam.totalMarks} total)`
                        : `${exam.marksPerQuestion ?? 1} mark${(exam.marksPerQuestion ?? 1) === 1 ? "" : "s"}/Q • ${exam.totalMarks} total`}
                  </span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-600">
                    Public:{" "}
                    {exam.plannedQuestions && exam.plannedQuestions > 0
                      ? `${exam.plannedQuestions} MCQs`
                      : "TBA"}
                    {exam.plannedMarks && exam.plannedMarks > 0
                      ? ` • ${exam.plannedMarks}m`
                      : ""}
                  </span>
                  <span className="rounded-lg bg-emerald-50 px-2 py-1 text-emerald-700">
                    {exam.approvedCount}/{exam.registrationCount} Approved
                  </span>
                  <span className="rounded-lg bg-indigo-50 px-2 py-1 text-indigo-700">
                    {exam.submittedCount} Submitted
                  </span>
                  <span className="rounded-lg bg-rose-50 px-2 py-1 text-rose-700">
                    Max {exam.maxTabSwitches} strikes
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => onOpenQuestions(exam.id)}
                  className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-[#0B1221] hover:bg-slate-200"
                >
                  Questions ({exam.questionCount})
                </button>
                <button
                  type="button"
                  onClick={() => onOpenResults(exam.id)}
                  className="rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                >
                  Results & Publish
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(exam)}
                  className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#2B4EFF]"
                  title="Edit Exam"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={busyExamId === exam.id}
                  onClick={() => setDeleteTarget(exam)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  title="Delete Exam"
                >
                  {busyExamId === exam.id ? (
                    <Loader2 className="h-4 w-4 animate-spin text-rose-600" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Confirm Delete Exam Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
              <Trash2 className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-[#0B1221]">Delete Exam?</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Delete <strong>{deleteTarget.code} — {deleteTarget.title}</strong> and all its
              questions, registrations, and results?
              {deleteTarget.questionCount > 0 && (
                <>
                  <br />
                  <span className="mt-1 inline-block font-semibold text-amber-700">
                    Tip: To keep its {deleteTarget.questionCount} question(s) for future exams,
                    cancel and change status to ARCHIVED instead.
                  </span>
                </>
              )}
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={busyExamId === deleteTarget.id}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyExamId === deleteTarget.id}
                onClick={handleDeleteConfirm}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {busyExamId === deleteTarget.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Yes, Delete Exam
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Exam Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/70 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#0B1221]">
                {editingId ? "Edit Exam Settings" : "Create New Competitive Exam"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field
                  label="Exam Code *"
                  value={form.code}
                  onChange={(v) => setForm((f) => ({ ...f, code: v }))}
                  placeholder="APT-2027"
                  required
                />
                <div className="sm:col-span-2">
                  <Field
                    label="Exam Title *"
                    value={form.title}
                    onChange={(v) => setForm((f) => ({ ...f, title: v }))}
                    placeholder="All-India Aptitude Championship"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Category *"
                  value={form.category}
                  onChange={(v) => setForm((f) => ({ ...f, category: v }))}
                  required
                />
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ExamStatus }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="UPCOMING">UPCOMING</option>
                    <option value="LIVE">LIVE</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Description *</label>
                <textarea
                  rows={2}
                  required
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field
                  label="Exam Date & Time *"
                  type="datetime-local"
                  value={form.examDate}
                  onChange={(v) => setForm((f) => ({ ...f, examDate: v }))}
                  required
                />
                <Field
                  label="Duration (Minutes) *"
                  type="number"
                  value={String(form.durationMinutes)}
                  onChange={(v) => setForm((f) => ({ ...f, durationMinutes: Number(v) }))}
                  required
                />
                <Field
                  label="Exam Fee (₹) *"
                  type="number"
                  value={String(form.fee)}
                  onChange={(v) => setForm((f) => ({ ...f, fee: Number(v) }))}
                  required
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <Field
                  label="Rank #1 Prize (₹)"
                  type="number"
                  value={String(form.prizeAmount)}
                  onChange={(v) => {
                    const amt = Math.max(0, Number(v) || 0);
                    setForm((f) => {
                      const nextTiers = f.prizeTiers.map((t, idx) =>
                        t.rankFrom === 1 || (idx === 0 && !f.prizeTiers.some((x) => x.rankFrom === 1))
                          ? { ...t, amount: amt }
                          : t
                      );
                      return {
                        ...f,
                        prizeAmount: amt,
                        prizeTiers: nextTiers,
                        prizeDetails: buildPrizeSummary(nextTiers, amt),
                      };
                    });
                  }}
                />
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">Negative Marks</label>
                    <div className="flex gap-1">
                      {[
                        { label: "0", val: 0 },
                        { label: "¼", val: 0.25 },
                        { label: "⅓", val: 0.33 },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, negativeMarks: p.val }))}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            Number(form.negativeMarks) === p.val
                              ? "bg-[#2B4EFF] text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                          title={`Set negative marking to ${p.val}`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step="0.01"
                    value={String(form.negativeMarks)}
                    onChange={(e) => setForm((f) => ({ ...f, negativeMarks: Number(e.target.value) }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                  />
                </div>
                <Field
                  label="Pass %"
                  type="number"
                  value={String(form.passingPercentage)}
                  onChange={(v) => setForm((f) => ({ ...f, passingPercentage: Number(v) }))}
                />
                <Field
                  label="Max Tab Strikes"
                  type="number"
                  value={String(form.maxTabSwitches)}
                  onChange={(v) => setForm((f) => ({ ...f, maxTabSwitches: Number(v) }))}
                />
              </div>

              {/* Exam-Wise Marks per Question Control */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-emerald-950">
                      Marks per Question (Applies to Exam)
                    </p>
                    <p className="text-[11px] text-emerald-800/80">
                      Pick 1, 2, 4, or any custom mark — changes apply to all questions in this exam.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 4].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, marksPerQuestion: preset }))}
                        className={`rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                          Number(form.marksPerQuestion) === preset
                            ? "bg-emerald-600 text-white shadow-sm"
                            : "border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={0.25}
                      max={100}
                      step="0.25"
                      value={form.marksPerQuestion}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          marksPerQuestion: Math.max(0.25, Number(e.target.value) || 1),
                        }))
                      }
                      aria-label="Marks per question"
                      className="w-20 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-extrabold text-[#0B1221] outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
                {editingId ? (
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-emerald-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.applyMarksToAll}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, applyMarksToAll: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 accent-emerald-600"
                    />
                    Apply <strong>{form.marksPerQuestion}</strong> mark
                    {Number(form.marksPerQuestion) === 1 ? "" : "s"}/Q to all existing questions in
                    this exam right now
                  </label>
                ) : (
                  <p className="text-[11px] text-emerald-800/80">
                    {form.copyFromExamId
                      ? `All copied questions will automatically be set to ${form.marksPerQuestion} mark${Number(form.marksPerQuestion) === 1 ? "" : "s"}/Q.`
                      : "You can also adjust marks anytime in the Questions Bank."}
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5">
                <Field
                  label="Announced MCQs (Visible on Landing Page)"
                  type="number"
                  value={form.plannedQuestions}
                  onChange={(v) => setForm((f) => ({ ...f, plannedQuestions: v }))}
                  placeholder="e.g. 50 (leave blank for TBA)"
                />
                <Field
                  label="Announced Total Marks (Visible on Landing Page)"
                  type="number"
                  value={form.plannedMarks}
                  onChange={(v) => setForm((f) => ({ ...f, plannedMarks: v }))}
                  placeholder="e.g. 100 (leave blank for TBA)"
                />
                <p className="sm:col-span-2 text-[11px] text-slate-600">
                  Only these announced numbers appear publicly. Actual uploaded questions stay
                  private so you can add questions anytime before the exam starts.
                </p>
              </div>

              {!editingId && exams.some((ex) => ex.questionCount > 0) && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                  <label className="mb-1 block text-xs font-bold text-emerald-900">
                    Reuse Question Set from a Past Exam (Optional)
                  </label>
                  <select
                    value={form.copyFromExamId}
                    onChange={(e) => setForm((f) => ({ ...f, copyFromExamId: e.target.value }))}
                    className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-[#0B1221]"
                  >
                    <option value="">Start with empty question bank</option>
                    {exams
                      .filter((ex) => ex.questionCount > 0)
                      .map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.code} — {ex.title} ({ex.questionCount} Qs • {ex.status})
                        </option>
                      ))}
                  </select>
                  <p className="mt-1 text-[10px] text-emerald-800/80">
                    Copies all stored questions into this new exam immediately. The original exam
                    keeps its copy safely.
                  </p>
                </div>
              )}

              <PrizeTiersEditor
                tiers={form.prizeTiers}
                onChange={(next) => {
                  const ps = getPrizeStats(next, 0);
                  setForm((f) => ({
                    ...f,
                    prizeTiers: next,
                    prizeAmount: ps.rankOnePrize,
                    prizeDetails: buildPrizeSummary(next, ps.rankOnePrize),
                  }));
                }}
              />

              <Field
                label="Prize Details Subtitle (Auto-filled or customize)"
                value={form.prizeDetails}
                onChange={(v) => setForm((f) => ({ ...f, prizeDetails: v }))}
              />

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Exam Instructions (one per line)
                </label>
                <p className="mb-1.5 text-[11px] text-slate-500">
                  Negative marking line is synced automatically from{" "}
                  <strong>
                    {Number(form.negativeMarks) > 0
                      ? `−${form.negativeMarks} marks`
                      : "No negative marking"}
                  </strong>{" "}
                  — no need to type it manually.
                </p>
                <textarea
                  rows={3}
                  value={form.instructionsText}
                  onChange={(e) => setForm((f) => ({ ...f, instructionsText: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                />
              </div>

              <div className="flex flex-wrap gap-5 text-xs font-semibold text-slate-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.shuffleQuestions}
                    onChange={(e) => setForm((f) => ({ ...f, shuffleQuestions: e.target.checked }))}
                  />
                  Shuffle question order per student
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.visibleOnLanding}
                    onChange={(e) => setForm((f) => ({ ...f, visibleOnLanding: e.target.checked }))}
                  />
                  Show on Landing Page
                </label>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingId ? "Save Exam Changes" : "Create Exam"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  step,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  step?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-bold text-slate-700">{label}</label>
      <input
        type={type}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-[#0B1221] outline-none focus:border-[#2B4EFF]"
      />
    </div>
  );
}
