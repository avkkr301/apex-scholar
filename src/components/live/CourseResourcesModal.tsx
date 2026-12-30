"use client";

import { useCallback, useEffect, useState } from "react";
import { Bookmark, ExternalLink, FileText, Loader2, PlayCircle, Plus, Trash2, X } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { CourseResource, CourseResourceKind } from "@/lib/types";

interface CourseResourcesModalProps {
  open: boolean;
  courseId: string;
  courseTitle: string;
  canManage: boolean;
  onClose: () => void;
}

const BOOKMARKS_KEY = "apex_revision_bookmarks_v1";

interface SavedBookmarkItem {
  id: string;
  courseId: string;
  courseTitle: string;
  kind: CourseResourceKind;
  title: string;
  url: string;
  savedAt: string;
}

export function CourseResourcesModal({
  open,
  courseId,
  courseTitle,
  canManage,
  onClose,
}: CourseResourcesModalProps) {
  const [resources, setResources] = useState<CourseResource[]>([]);
  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | CourseResourceKind>("ALL");
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    try {
      const raw = localStorage.getItem(BOOKMARKS_KEY);
      const list = raw ? (JSON.parse(raw) as SavedBookmarkItem[]) : [];
      setSavedIds(new Set(list.map((b) => b.id)));
    } catch {
      setSavedIds(new Set());
    }
  }, [open]);

  const toggleBookmark = (r: CourseResource) => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_KEY);
      const list: SavedBookmarkItem[] = raw ? (JSON.parse(raw) as SavedBookmarkItem[]) : [];
      const exists = list.some((b) => b.id === r.id);
      const next = exists
        ? list.filter((b) => b.id !== r.id)
        : [
            {
              id: r.id,
              courseId,
              courseTitle,
              kind: r.kind,
              title: r.title,
              url: r.url,
              savedAt: new Date().toISOString(),
            },
            ...list.slice(0, 49),
          ];
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
      setSavedIds(new Set(next.map((b) => b.id)));
      window.dispatchEvent(new Event("apex-bookmarks-updated"));
    } catch {
      // ignore storage quota errors
    }
  };

  // Teacher/Admin add form
  const [kind, setKind] = useState<CourseResourceKind>("REPLAY");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [isFreePreview, setIsFreePreview] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/courses/${courseId}/resources`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Failed to load replays & notes.");
      setTableReady(json.tableReady !== false);
      setResources((json.resources ?? []) as CourseResource[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load resources.");
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  if (!open) return null;

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/courses/${courseId}/resources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, title, url, notes, isFreePreview }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Failed to add resource.");
      setTitle("");
      setUrl("");
      setNotes("");
      setIsFreePreview(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (resourceId: string) => {
    const res = await fetch(
      `/api/courses/${courseId}/resources?resourceId=${encodeURIComponent(resourceId)}`,
      { method: "DELETE" }
    );
    if (res.ok) setResources((prev) => prev.filter((r) => r.id !== resourceId));
  };

  const visible =
    filter === "ALL" ? resources : resources.filter((r) => r.kind === filter);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-lg font-extrabold text-[#0B1221]">
              Recorded Replays &amp; PDF Notes
            </h3>
            <p className="text-xs font-semibold text-slate-500">{courseTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {canManage && (
            <form
              onSubmit={submitAdd}
              className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4"
            >
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#2B4EFF]">
                <Plus className="h-3.5 w-3.5" /> Add Replay Link or PDF Notes
              </p>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as CourseResourceKind)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0B1221] outline-none"
                >
                  <option value="REPLAY">Video Replay</option>
                  <option value="NOTES">PDF / Study Notes</option>
                </select>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Lecture 01 — HTML Basics"
                  className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://youtube.com/... or https://drive.google.com/..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
              />
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional short note or homework instruction..."
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                />
                <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={isFreePreview}
                    onChange={(e) => setIsFreePreview(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-600"
                  />
                  Free Demo
                </label>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC] disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  Save
                </button>
              </div>
            </form>
          )}

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}

          {!tableReady && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
              Run the latest SQL migration in Supabase to enable Course Replays &amp; Notes storage.
            </p>
          )}

          <div className="flex gap-2">
            {(["ALL", "REPLAY", "NOTES"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                  filter === f
                    ? "bg-[#0B1221] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {f === "ALL" ? `All (${resources.length})` : f === "REPLAY" ? "Replays" : "PDF Notes"}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-[#2B4EFF]" />
            </div>
          ) : visible.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
              No {filter === "REPLAY" ? "replays" : filter === "NOTES" ? "notes" : "resources"} uploaded yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {visible.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        r.kind === "REPLAY"
                          ? "bg-red-100 text-red-600"
                          : "bg-indigo-100 text-[#2B4EFF]"
                      }`}
                    >
                      {r.kind === "REPLAY" ? (
                        <PlayCircle className="h-5 w-5" />
                      ) : (
                        <FileText className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-xs font-extrabold text-[#0B1221]">{r.title}</p>
                        {r.isFreePreview && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-extrabold uppercase text-emerald-800">
                            Free Demo
                          </span>
                        )}
                      </div>
                      {r.notes && (
                        <p className="mt-0.5 text-[11px] text-slate-600">{r.notes}</p>
                      )}
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {formatDateTime(r.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleBookmark(r)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                        savedIds.has(r.id)
                          ? "border-amber-300 bg-amber-100 text-amber-900"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                      title={savedIds.has(r.id) ? "Saved for Revision" : "Save for Revision"}
                    >
                      <Bookmark
                        className={`h-3.5 w-3.5 ${savedIds.has(r.id) ? "fill-amber-600 text-amber-600" : ""}`}
                      />
                      <span className="hidden sm:inline">{savedIds.has(r.id) ? "Saved" : "Save"}</span>
                    </button>
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#2B4EFF] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#1E38CC]"
                    >
                      {r.kind === "REPLAY" ? "Watch" : "Open PDF"}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => remove(r.id)}
                        className="rounded-xl border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                        title="Delete resource"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
