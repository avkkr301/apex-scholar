"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Megaphone, Send, Trash2 } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { Course } from "@/lib/types";

interface BroadcastRow {
  id: string;
  title: string;
  message: string;
  href: string;
  target_course_id: string | null;
  created_at: string;
}

export function AdminBroadcastCard({ courses }: { courses: Course[] }) {
  const [broadcasts, setBroadcasts] = useState<BroadcastRow[]>([]);
  const [tableReady, setTableReady] = useState(true);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [href, setHref] = useState("/dashboard?tab=live-classes");
  const [targetCourseId, setTargetCourseId] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/broadcast", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json().catch(() => ({}));
    setTableReady(json.tableReady !== false);
    setBroadcasts((json.broadcasts ?? []) as BroadcastRow[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          message,
          href,
          targetCourseId: targetCourseId || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Failed to send blast.");
      setTitle("");
      setMessage("");
      setNotice({ type: "ok", text: "In-app notification blast sent to students!" });
      await load();
    } catch (err) {
      setNotice({ type: "err", text: err instanceof Error ? err.message : "Failed to send." });
    } finally {
      setSending(false);
    }
  };

  const remove = async (id: string) => {
    const res = await fetch(`/api/admin/broadcast?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) setBroadcasts((prev) => prev.filter((b) => b.id !== id));
  };

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1221]">
            <Megaphone className="h-4 w-4 text-amber-600" />
            One-Click In-App Announcement Blast (Notification Bell)
          </h3>
          <p className="text-xs text-slate-600">
            Push instant alerts straight into students&apos; live bell badge — no email needed.
          </p>
        </div>
      </div>

      {!tableReady && (
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-100/70 px-3 py-2 text-xs font-semibold text-amber-900">
          Run the latest SQL migration (<code>student_broadcasts</code>) in Supabase to enable blasts.
        </p>
      )}

      <form onSubmit={send} className="mt-4 grid gap-2.5 sm:grid-cols-2">
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Short alert title (e.g. Live Class Starts at 7 PM!)"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
        />
        <select
          value={targetCourseId}
          onChange={(e) => setTargetCourseId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none"
        >
          <option value="">All Students (Platform-Wide)</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              Only {c.code} — {c.title}
            </option>
          ))}
        </select>
        <input
          type="text"
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Alert message..."
          className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
        />
        <input
          type="text"
          value={href}
          onChange={(e) => setHref(e.target.value)}
          placeholder="Link path (e.g. /dashboard?tab=live-classes)"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs outline-none"
        />
        <button
          type="submit"
          disabled={sending}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B1221] px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Send Bell Blast
        </button>
      </form>

      {notice && (
        <p
          className={`mt-2.5 text-xs font-bold ${
            notice.type === "ok" ? "text-emerald-700" : "text-rose-600"
          }`}
        >
          {notice.text}
        </p>
      )}

      {broadcasts.length > 0 && (
        <div className="mt-4 space-y-2 border-t border-amber-200/70 pt-3">
          {broadcasts.slice(0, 4).map((b) => (
            <div
              key={b.id}
              className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-extrabold text-[#0B1221]">{b.title}</p>
                <p className="text-slate-600">{b.message}</p>
                <p className="mt-0.5 text-[10px] text-slate-400">{formatDateTime(b.created_at)}</p>
              </div>
              <button
                type="button"
                onClick={() => remove(b.id)}
                className="shrink-0 rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                title="Delete broadcast"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
