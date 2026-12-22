"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Copy,
  Inbox,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { ContactMessage, ContactMessageStatus } from "@/lib/types";

interface MessagesResponse {
  messages: ContactMessage[];
  counts: {
    total: number;
    new: number;
    inReview: number;
    resolved: number;
  };
}

function getStatusBadge(status: ContactMessageStatus) {
  switch (status) {
    case "NEW":
      return {
        label: "New",
        cls: "border-amber-200 bg-amber-50 text-amber-800",
      };
    case "IN_REVIEW":
      return {
        label: "In Review",
        cls: "border-indigo-200 bg-indigo-50 text-[#2B4EFF]",
      };
    case "RESOLVED":
      return {
        label: "Resolved",
        cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
      };
  }
}

export function AdminMessagesTab({ onCountsChanged }: { onCountsChanged?: () => void }) {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [counts, setCounts] = useState({ total: 0, new: 0, inReview: 0, resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filter, setFilter] = useState<"ALL" | ContactMessageStatus>("ALL");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [replyDraft, setReplyDraft] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContactMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/messages", { cache: "no-store" });
      const json: MessagesResponse & { error?: string } = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to load messages.");
        return;
      }
      setMessages(json.messages ?? []);
      setCounts(json.counts ?? { total: 0, new: 0, inReview: 0, resolved: 0 });
      setSelectedId((prev) => {
        if (prev && json.messages.some((m) => m.id === prev)) return prev;
        return json.messages[0]?.id ?? null;
      });
    } catch {
      setError("Network error while loading contact messages.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  const selected = messages.find((m) => m.id === selectedId) ?? null;

  useEffect(() => {
    setNoteDraft(selected?.adminNote ?? "");
    setReplyDraft(selected?.adminReply ?? "");
    setSavedNotice(null);
  }, [selected?.id, selected?.adminNote, selected?.adminReply]);

  const filtered = messages.filter((m) => {
    if (filter !== "ALL" && m.status !== filter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      m.ticketId.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.replyContact.toLowerCase().includes(q) ||
      (m.regNo ?? "").toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q) ||
      m.subject.toLowerCase().includes(q) ||
      m.message.toLowerCase().includes(q)
    );
  });

  const recomputeCounts = (list: ContactMessage[]) => ({
    total: list.length,
    new: list.filter((m) => m.status === "NEW").length,
    inReview: list.filter((m) => m.status === "IN_REVIEW").length,
    resolved: list.filter((m) => m.status === "RESOLVED").length,
  });

  const updateMessage = async (
    id: string,
    patch: { status?: ContactMessageStatus; adminNote?: string; adminReply?: string }
  ) => {
    setSavingId(id);
    setSavedNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/messages/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to update message.");
        return;
      }
      const next = messages.map((m) => (m.id === id ? (json.message as ContactMessage) : m));
      setMessages(next);
      setCounts(recomputeCounts(next));
      setSavedNotice("Saved!");
      onCountsChanged?.();
      setTimeout(() => setSavedNotice(null), 1800);
    } catch {
      setError("Network error while saving update.");
    } finally {
      setSavingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/messages/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to delete message.");
        return;
      }
      const next = messages.filter((m) => m.id !== deleteTarget.id);
      setMessages(next);
      setCounts(recomputeCounts(next));
      if (selectedId === deleteTarget.id) {
        setSelectedId(next[0]?.id ?? null);
      }
      setDeleteTarget(null);
      onCountsChanged?.();
    } catch {
      setError("Network error while deleting message.");
    } finally {
      setDeleting(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Header KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Messages
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#0B1221]">{counts.total}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">New</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">{counts.new}</p>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#2B4EFF]">
            In Review
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#2B4EFF]">{counts.inReview}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Resolved
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{counts.resolved}</p>
        </div>
      </div>

      {/* Filters & search toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "ALL", label: `All (${counts.total})` },
              { id: "NEW", label: `New (${counts.new})` },
              { id: "IN_REVIEW", label: `In Review (${counts.inReview})` },
              { id: "RESOLVED", label: `Resolved (${counts.resolved})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                filter === f.id
                  ? "bg-[#0B1221] text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, Reg No, ticket..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#2B4EFF]"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={loadMessages}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
          {error}
        </div>
      )}

      {/* Main split inbox */}
      {loading && messages.length === 0 ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm font-semibold text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading Contact Us submissions...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <Inbox className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-[#0B1221]">No messages found</p>
          <p className="mt-1 text-xs text-slate-500">
            Submissions from the public <strong>/contact</strong> page will appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: message list */}
          <div className="lg:col-span-5 space-y-2 max-h-[640px] overflow-y-auto pr-1">
            {filtered.map((m) => {
              const badge = getStatusBadge(m.status);
              const active = selected?.id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedId(m.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    active
                      ? "border-[#2B4EFF] bg-indigo-50/40 shadow-sm"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-extrabold text-[#2B4EFF]">
                      {m.ticketId}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-1 text-sm font-extrabold text-[#0B1221]">
                    {m.subject}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{m.message}</p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="font-semibold text-slate-600">{m.name}</span>
                    <span>{formatDateTime(m.createdAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: detail view */}
          <div className="lg:col-span-7">
            {selected ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#2B4EFF]">
                        {selected.ticketId}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText("ticket", selected.ticketId)}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-200"
                      >
                        <Copy className="h-2.5 w-2.5" />
                        {copiedKey === "ticket" ? "Copied" : "Copy"}
                      </button>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                          getStatusBadge(selected.status).cls
                        }`}
                      >
                        {getStatusBadge(selected.status).label}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                        {selected.category}
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold text-[#0B1221]">{selected.subject}</h3>
                    <p className="inline-flex items-center gap-1 text-xs text-slate-400">
                      <Clock className="h-3.5 w-3.5" />
                      Submitted {formatDateTime(selected.createdAt)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selected)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>

                {/* Sender details */}
                <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Name
                    </p>
                    <p className="mt-0.5 text-xs font-extrabold text-[#0B1221]">{selected.name}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Reply Contact
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <p className="truncate text-xs font-extrabold text-[#0B1221]">
                        {selected.replyContact}
                      </p>
                      <button
                        type="button"
                        onClick={() => copyText("contact", selected.replyContact)}
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                        title="Copy contact"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Registration No.
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-extrabold text-[#2B4EFF]">
                      {selected.regNo || "—"}
                    </p>
                  </div>
                </div>

                {/* Message body */}
                <div>
                  <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Message
                  </p>
                  <div className="whitespace-pre-wrap rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-700">
                    {selected.message}
                  </div>
                </div>

                {/* Status controls */}
                <div>
                  <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Update Status
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(["NEW", "IN_REVIEW", "RESOLVED"] as ContactMessageStatus[]).map((st) => {
                      const active = selected.status === st;
                      const label =
                        st === "NEW" ? "New" : st === "IN_REVIEW" ? "In Review" : "Resolved";
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={savingId === selected.id || active}
                          onClick={() => updateMessage(selected.id, { status: st })}
                          className={`rounded-xl px-4 py-2 text-xs font-bold transition disabled:cursor-default ${
                            active
                              ? st === "RESOLVED"
                                ? "bg-emerald-600 text-white"
                                : st === "IN_REVIEW"
                                  ? "bg-[#2B4EFF] text-white"
                                  : "bg-amber-500 text-[#0B1221]"
                              : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Public reply to student */}
                <div className="space-y-2 border-t border-slate-100 pt-4">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                    Public Reply to Student (Visible in Ticket Tracker)
                  </label>
                  <textarea
                    rows={3}
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    placeholder="Write your official reply here. The student can view this on /contact → Track Ticket & Reply using their Reference ID."
                    className="w-full rounded-xl border border-emerald-300 bg-emerald-50/30 p-3 text-xs outline-none focus:border-emerald-600"
                  />
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingId === selected.id}
                      onClick={() =>
                        updateMessage(selected.id, {
                          adminReply: replyDraft,
                          status: selected.status === "NEW" && replyDraft.trim() ? "IN_REVIEW" : selected.status,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {savingId === selected.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save Reply
                    </button>
                    <button
                      type="button"
                      disabled={savingId === selected.id || !replyDraft.trim()}
                      onClick={() =>
                        updateMessage(selected.id, {
                          adminReply: replyDraft,
                          status: "RESOLVED",
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-50"
                    >
                      Reply &amp; Mark Resolved
                    </button>
                  </div>
                </div>

                {/* Admin note */}
                <div className="space-y-2 border-t border-slate-100 pt-4">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Internal Admin Note (Private — Admins Only)
                  </label>
                  <textarea
                    rows={3}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Record follow-up details (e.g. Called student, verified UTR, refunded on date...)"
                    className="w-full rounded-xl border border-slate-300 p-3 text-xs outline-none focus:border-[#2B4EFF]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-700">
                      {savedNotice && (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" /> {savedNotice}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      disabled={savingId === selected.id}
                      onClick={() => updateMessage(selected.id, { adminNote: noteDraft })}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      {savingId === selected.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save Note
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[260px] items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white text-xs font-semibold text-slate-400">
                Select a message from the list to view full details.
              </div>
            )}
          </div>
        </div>
      )}

      {/* In-app delete confirm modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#0B1221]">Delete Message?</h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl bg-slate-100 p-1.5 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Permanently remove inquiry <strong>{deleteTarget.ticketId}</strong> from{" "}
              <strong>{deleteTarget.name}</strong>? This action cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
