"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownWideNarrow,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { formatDateTime, formatTimeTaken } from "@/lib/format";
import type { SampleLeaderboard, SampleLeaderboardEntry } from "@/lib/types";
import type { AdminExamRow } from "./AdminExamsTab";

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function makeDefaultEntries(totalMarks: number, durationMinutes: number): SampleLeaderboardEntry[] {
  const safeTotal = Math.max(1, totalMarks || 100);
  const totalSec = Math.max(300, (durationMinutes || 60) * 60);
  const seed = [
    { name: "Aarav Sharma", college: "NIT Bhopal", course: "B.Tech CSE", pct: 0.94, acc: 96, tf: 0.68 },
    { name: "Ananya Verma", college: "DTU Delhi", course: "B.Tech IT", pct: 0.9, acc: 92, tf: 0.72 },
    { name: "Rohan Kulkarni", college: "VIT Vellore", course: "BCA", pct: 0.87, acc: 89, tf: 0.76 },
    { name: "Priya Nair", college: "BITS Pilani", course: "B.Sc CS", pct: 0.83, acc: 86, tf: 0.8 },
    { name: "Karthik Reddy", college: "IIIT Hyderabad", course: "B.Tech ECE", pct: 0.8, acc: 82, tf: 0.84 },
  ];
  return seed.map((s, i) => ({
    rank: i + 1,
    studentName: s.name,
    college: s.college,
    course: s.course,
    score: Number((safeTotal * s.pct).toFixed(safeTotal >= 50 ? 1 : 2)),
    totalMarks: safeTotal,
    accuracy: s.acc,
    timeTakenSeconds: Math.round(totalSec * s.tf),
  }));
}

interface AdminSampleRankingsTabProps {
  exams: AdminExamRow[];
}

export function AdminSampleRankingsTab({ exams }: AdminSampleRankingsTabProps) {
  const [items, setItems] = useState<SampleLeaderboard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SampleLeaderboard | null>(null);

  const [form, setForm] = useState({
    examId: "",
    examCode: "",
    examTitle: "",
    examCategory: "Mock Assessment",
    examDate: toDatetimeLocal(new Date().toISOString()),
    durationMinutes: 60,
    totalMarks: 100,
    visible: true,
    entries: makeDefaultEntries(100, 60),
  });

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/sample-leaderboards", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to load sample rankings.");
        return;
      }
      setItems(json.items ?? []);
    } catch {
      setError("Network error while loading sample rankings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const openCreate = (prefillExam?: AdminExamRow) => {
    setEditingId(null);
    setError(null);
    setMessage(null);
    const totalMarks =
      prefillExam?.plannedMarks && prefillExam.plannedMarks > 0
        ? prefillExam.plannedMarks
        : prefillExam?.totalMarks && prefillExam.totalMarks > 0
          ? prefillExam.totalMarks
          : 100;
    const duration = prefillExam?.durationMinutes ?? 60;
    setForm({
      examId: prefillExam?.id ?? "",
      examCode: prefillExam?.code ?? "SAMPLE-01",
      examTitle: prefillExam?.title ?? "",
      examCategory: prefillExam?.category ?? "Mock Assessment",
      examDate: toDatetimeLocal(prefillExam?.examDate ?? new Date().toISOString()),
      durationMinutes: duration,
      totalMarks,
      visible: true,
      entries: makeDefaultEntries(totalMarks, duration),
    });
    setModalOpen(true);
  };

  const openEdit = (item: SampleLeaderboard) => {
    setEditingId(item.id);
    setError(null);
    setMessage(null);
    setForm({
      examId: item.examId ?? "",
      examCode: item.examCode,
      examTitle: item.examTitle,
      examCategory: item.examCategory,
      examDate: toDatetimeLocal(item.examDate),
      durationMinutes: item.durationMinutes,
      totalMarks: item.totalMarks,
      visible: item.visible,
      entries:
        item.entries.length > 0
          ? item.entries.map((e) => ({ ...e }))
          : makeDefaultEntries(item.totalMarks, item.durationMinutes),
    });
    setModalOpen(true);
  };

  const handleLinkExamChange = (examId: string) => {
    if (!examId) {
      setForm((f) => ({ ...f, examId: "" }));
      return;
    }
    const found = exams.find((e) => e.id === examId);
    if (!found) return;
    const totalMarks =
      found.plannedMarks && found.plannedMarks > 0
        ? found.plannedMarks
        : found.totalMarks > 0
          ? found.totalMarks
          : 100;
    setForm((f) => ({
      ...f,
      examId: found.id,
      examCode: found.code,
      examTitle: found.title,
      examCategory: found.category,
      examDate: toDatetimeLocal(found.examDate),
      durationMinutes: found.durationMinutes,
      totalMarks,
      entries: f.entries.map((row) => ({ ...row, totalMarks })),
    }));
  };

  const updateEntry = (index: number, patch: Partial<SampleLeaderboardEntry>) => {
    setForm((f) => ({
      ...f,
      entries: f.entries.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    }));
  };

  const addEntryRow = () => {
    setForm((f) => {
      const nextRank = f.entries.length + 1;
      return {
        ...f,
        entries: [
          ...f.entries,
          {
            rank: nextRank,
            studentName: "",
            college: "",
            course: "",
            score: Math.max(0, Math.round(f.totalMarks * 0.7)),
            totalMarks: f.totalMarks,
            accuracy: 75,
            timeTakenSeconds: Math.round((f.durationMinutes || 60) * 60 * 0.8),
          },
        ],
      };
    });
  };

  const removeEntryRow = (index: number) => {
    setForm((f) => ({
      ...f,
      entries: f.entries.filter((_, idx) => idx !== index),
    }));
  };

  const autoSortAndRank = () => {
    setForm((f) => {
      const sorted = [...f.entries]
        .sort((a, b) => b.score - a.score || a.timeTakenSeconds - b.timeTakenSeconds)
        .map((row, idx) => ({ ...row, rank: idx + 1, totalMarks: f.totalMarks }));
      return { ...f, entries: sorted };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const cleanEntries = form.entries
      .filter((r) => r.studentName.trim().length > 0 && r.college.trim().length > 0)
      .map((r, idx) => ({
        rank: Math.max(1, Math.floor(Number(r.rank) || idx + 1)),
        studentName: r.studentName.trim(),
        college: r.college.trim(),
        ...(r.course?.trim() ? { course: r.course.trim() } : {}),
        score: Math.max(0, Number(r.score) || 0),
        totalMarks: Math.max(1, Number(form.totalMarks) || 100),
        accuracy: Math.max(0, Math.min(100, Number(r.accuracy) || 0)),
        timeTakenSeconds: Math.max(1, Math.floor(Number(r.timeTakenSeconds) || 60)),
      }))
      .sort((a, b) => a.rank - b.rank);

    const payload = {
      examId: form.examId || null,
      examCode: form.examCode.trim(),
      examTitle: form.examTitle.trim(),
      examCategory: form.examCategory.trim() || "Mock Assessment",
      examDate: form.examDate ? new Date(form.examDate).toISOString() : null,
      durationMinutes: Math.max(1, Number(form.durationMinutes) || 60),
      totalMarks: Math.max(1, Number(form.totalMarks) || 100),
      visible: form.visible,
      entries: cleanEntries,
    };

    setSaving(true);
    try {
      const res = await fetch(
        editingId
          ? `/api/admin/sample-leaderboards/${editingId}`
          : "/api/admin/sample-leaderboards",
        {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to save sample ranking.");
        return;
      }
      setModalOpen(false);
      setMessage(
        editingId
          ? "Sample ranking updated and live on landing page!"
          : "Sample ranking added successfully!"
      );
      await loadItems();
    } catch {
      setError("Network error while saving sample ranking.");
    } finally {
      setSaving(false);
    }
  };

  const toggleVisible = async (item: SampleLeaderboard) => {
    setBusyId(item.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/sample-leaderboards/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visible: !item.visible }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to toggle visibility.");
        return;
      }
      setItems((prev) => prev.map((x) => (x.id === item.id ? json.item : x)));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/sample-leaderboards/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error ?? "Failed to delete sample ranking.");
        return;
      }
      setItems((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      setDeleteTarget(null);
      setMessage("Sample ranking removed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#0B1221]">
            Sample / Demo Rankings Manager
          </h2>
          <p className="text-xs text-slate-500">
            Add, edit, or remove illustrative exam-wise student rankings shown on the landing page.{" "}
            <strong>Whenever real results are published for an exam, dummy rows automatically disappear.</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreate()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1E38CC]"
        >
          <Plus className="h-4 w-4" /> Add Sample Ranking
        </button>
      </div>

      {/* Quick import strip from existing exams */}
      {exams.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-[#2B4EFF]">
            <Sparkles className="h-3.5 w-3.5" /> Quick-Create for Exam:
          </span>
          {exams.slice(0, 6).map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => openCreate(ex)}
              className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 font-bold text-slate-700 hover:bg-indigo-100 hover:text-[#2B4EFF]"
            >
              + {ex.code}
            </button>
          ))}
        </div>
      )}

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#2B4EFF]" />
          Loading sample rankings...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Users className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-[#0B1221]">
            No custom sample rankings configured yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Click <strong>Add Sample Ranking</strong> above to create fully customized exam names,
            exam dates, and student leaderboard entries.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => {
            const linkedExam = item.examId ? exams.find((e) => e.id === item.examId) : null;
            const overriddenByReal = Boolean(linkedExam?.resultsPublished);
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#2B4EFF]">
                        {item.examCode}
                      </span>
                      {overriddenByReal ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          Auto-Hidden (Real Results Published)
                        </span>
                      ) : item.visible ? (
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-[#2B4EFF]">
                          Visible on Landing
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                          Hidden
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold text-slate-400">
                      {item.entries.length} student{item.entries.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  <h3 className="mt-2 text-base font-extrabold text-[#0B1221]">
                    {item.examTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {item.examCategory}
                    {item.examDate ? ` • ${formatDateTime(item.examDate)}` : ""} •{" "}
                    {item.totalMarks} marks • {item.durationMinutes} min
                  </p>

                  {item.entries.length > 0 && (
                    <div className="mt-3 space-y-1.5 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                      {item.entries.slice(0, 5).map((r, i) => (
                        <div key={i} className="flex items-center justify-between gap-2">
                          <div className="min-w-0 truncate">
                            <span className="mr-1.5 font-mono font-extrabold text-[#2B4EFF]">
                              #{r.rank}
                            </span>
                            <span className="font-bold text-[#0B1221]">{r.studentName}</span>
                            <span className="text-slate-500"> ({r.college})</span>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] font-bold text-slate-700">
                            {r.score}/{r.totalMarks} • {r.accuracy}% •{" "}
                            {formatTimeTaken(r.timeTakenSeconds)}
                          </span>
                        </div>
                      ))}
                      {item.entries.length > 5 && (
                        <p className="text-[10px] font-semibold text-slate-400">
                          +{item.entries.length - 5} more student(s)
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => toggleVisible(item)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {item.visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {item.visible ? "Hide" : "Show"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-[#0B1221]">
                {editingId ? "Edit Sample Exam Ranking" : "Add Sample Exam Ranking"}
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
              {/* Optional link to real exam */}
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5">
                <label className="mb-1 block text-xs font-bold text-indigo-950">
                  Link to Existing Exam (Optional — Auto-hides when real results publish)
                </label>
                <select
                  value={form.examId}
                  onChange={(e) => handleLinkExamChange(e.target.value)}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-[#0B1221]"
                >
                  <option value="">Standalone custom exam (not linked)</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.code} — {ex.title} ({ex.resultsPublished ? "PUBLISHED" : ex.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Exam Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.examCode}
                    onChange={(e) => setForm((f) => ({ ...f, examCode: e.target.value }))}
                    placeholder="CBT-2026"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Exam Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.examTitle}
                    onChange={(e) => setForm((f) => ({ ...f, examTitle: e.target.value }))}
                    placeholder="National Aptitude Assessment 2026"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Category</label>
                  <input
                    type="text"
                    required
                    value={form.examCategory}
                    onChange={(e) => setForm((f) => ({ ...f, examCategory: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Date of Exam
                  </label>
                  <input
                    type="datetime-local"
                    value={form.examDate}
                    onChange={(e) => setForm((f) => ({ ...f, examDate: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Total Marks *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.totalMarks}
                    onChange={(e) => {
                      const val = Math.max(1, Number(e.target.value) || 1);
                      setForm((f) => ({
                        ...f,
                        totalMarks: val,
                        entries: f.entries.map((row) => ({ ...row, totalMarks: val })),
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    required
                    value={form.durationMinutes}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        durationMinutes: Math.max(1, Number(e.target.value) || 60),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.visible}
                  onChange={(e) => setForm((f) => ({ ...f, visible: e.target.checked }))}
                  className="h-4 w-4 accent-[#2B4EFF]"
                />
                Show this sample ranking on the landing page
              </label>

              {/* Student rows editor */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Ranked Students ({form.entries.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={autoSortAndRank}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-[#2B4EFF] hover:bg-indigo-100"
                    >
                      <ArrowDownWideNarrow className="h-3.5 w-3.5" /> Auto-Sort &amp; Rank
                    </button>
                    <button
                      type="button"
                      onClick={addEntryRow}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0B1221] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Student
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {form.entries.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-2 items-end gap-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-1">
                        <label className="mb-0.5 block text-[10px] font-bold text-slate-400">
                          Rank
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={row.rank}
                          onChange={(e) => updateEntry(idx, { rank: Number(e.target.value) })}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs font-bold"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-0.5 block text-[10px] font-bold text-slate-400">
                          Student Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={row.studentName}
                          onChange={(e) => updateEntry(idx, { studentName: e.target.value })}
                          placeholder="Full name"
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-0.5 block text-[10px] font-bold text-slate-400">
                          College *
                        </label>
                        <input
                          type="text"
                          required
                          value={row.college}
                          onChange={(e) => updateEntry(idx, { college: e.target.value })}
                          placeholder="College name"
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="mb-0.5 block text-[10px] font-bold text-slate-400">
                          Score
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={form.totalMarks}
                          step="0.25"
                          value={row.score}
                          onChange={(e) => updateEntry(idx, { score: Number(e.target.value) })}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs font-bold"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="mb-0.5 block text-[10px] font-bold text-slate-400">
                          Acc%
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={row.accuracy}
                          onChange={(e) => updateEntry(idx, { accuracy: Number(e.target.value) })}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-0.5 block text-[10px] font-bold text-slate-400">
                          Time (sec)
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={row.timeTakenSeconds}
                          onChange={(e) =>
                            updateEntry(idx, { timeTakenSeconds: Number(e.target.value) })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div className="flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => removeEntryRow(idx)}
                          title="Remove student"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingId ? "Update Sample Ranking" : "Save Sample Ranking"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirm modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#0B1221]">Delete Sample Ranking?</h3>
            <p className="mt-2 text-xs text-slate-600">
              Remove <strong>{deleteTarget.examCode} — {deleteTarget.examTitle}</strong> and its{" "}
              {deleteTarget.entries.length} student row(s)?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={confirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {busyId === deleteTarget.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
