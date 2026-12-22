"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  MessageSquareText,
  Search,
  Send,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { ContactMessageStatus } from "@/lib/types";

const CATEGORIES = [
  "Payment / Screenshot Issue",
  "Exam & Technical Help",
  "Refund Request",
  "Result / Rank Query",
  "Account / Profile Help",
  "Privacy / Data Deletion",
  "General Inquiry",
] as const;

interface PrefillReg {
  regNo: string;
  examCode: string;
  examTitle: string;
}

interface TicketView {
  ticketId: string;
  name?: string;
  regNo?: string | null;
  category: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  adminReply: string | null;
  repliedAt: string | null;
  createdAt: string;
}

function statusPill(status: ContactMessageStatus) {
  if (status === "RESOLVED") {
    return { label: "Resolved", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" };
  }
  if (status === "IN_REVIEW") {
    return { label: "In Review", cls: "border-indigo-200 bg-indigo-50 text-[#2B4EFF]" };
  }
  return { label: "New / Pending", cls: "border-amber-200 bg-amber-50 text-amber-800" };
}

export function ContactForm() {
  const [mode, setMode] = useState<"send" | "track">("send");

  // Send form state
  const [name, setName] = useState("");
  const [replyContact, setReplyContact] = useState("");
  const [regNo, setRegNo] = useState("");
  const [category, setCategory] =
    useState<(typeof CATEGORIES)[number]>("Payment / Screenshot Issue");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // honeypot

  const [loggedIn, setLoggedIn] = useState(false);
  const [myRegs, setMyRegs] = useState<PrefillReg[]>([]);
  const [myTickets, setMyTickets] = useState<TicketView[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Track form state
  const [trackTicketId, setTrackTicketId] = useState("");
  const [trackContact, setTrackContact] = useState("");
  const [tracking, setTracking] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackedResult, setTrackedResult] = useState<TicketView | null>(null);

  const loadPrefill = async () => {
    try {
      const res = await fetch("/api/contact/prefill", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json.loggedIn && json.prefill) {
        setLoggedIn(true);
        setName((prev) => prev || json.prefill.name || "");
        setReplyContact((prev) => prev || json.prefill.mobile || "");
        setTrackContact((prev) => prev || json.prefill.mobile || "");
        setRegNo((prev) => prev || json.prefill.latestRegNo || "");
        setMyRegs(json.registrations ?? []);
        setMyTickets(json.tickets ?? []);
      }
    } catch {
      // Guest user — silently ignore
    }
  };

  useEffect(() => {
    loadPrefill();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          replyContact: replyContact.trim(),
          regNo: regNo.trim(),
          category,
          subject: subject.trim(),
          message: message.trim(),
          website,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to submit your message. Please try again.");
        return;
      }
      setSubmittedTicket(json.ticketId ?? "SUP-RECEIVED");
      setTrackTicketId(json.ticketId ?? "");
      if (!loggedIn) {
        setName("");
        setReplyContact("");
        setRegNo("");
      }
      setSubject("");
      setMessage("");
      setWebsite("");
      if (loggedIn) {
        loadPrefill();
      }
    } catch {
      setError("Network error while submitting your message. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tracking) return;
    setTrackError(null);
    setTrackedResult(null);
    setTracking(true);
    try {
      const res = await fetch("/api/contact/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketId: trackTicketId.trim(),
          replyContact: trackContact.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTrackError(json.error ?? "Ticket not found.");
        return;
      }
      setTrackedResult(json.ticket);
    } catch {
      setTrackError("Network error while checking ticket status.");
    } finally {
      setTracking(false);
    }
  };

  const handleCopyTicket = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode switcher */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-100 p-1.5">
        <button
          type="button"
          onClick={() => setMode("send")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
            mode === "send"
              ? "bg-white text-[#0B1221] shadow-sm"
              : "text-slate-500 hover:text-[#0B1221]"
          }`}
        >
          <Send className="h-3.5 w-3.5" />
          Send Message
        </button>
        <button
          type="button"
          onClick={() => setMode("track")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
            mode === "track"
              ? "bg-white text-[#0B1221] shadow-sm"
              : "text-slate-500 hover:text-[#0B1221]"
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          Track Ticket &amp; Reply
          {myTickets.length > 0 && (
            <span className="rounded-full bg-[#2B4EFF] px-1.5 py-0.5 text-[10px] font-bold text-white">
              {myTickets.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: SEND MESSAGE */}
      {mode === "send" && (
        <>
          {submittedTicket ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-[#0B1221]">Message Sent Successfully!</h3>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-600">
                  Save your Reference ID below. Check the{" "}
                  <strong>Track Ticket &amp; Reply</strong> tab anytime to view the admin&apos;s
                  response directly on this page.
                </p>
              </div>

              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Reference ID:
                </span>
                <span className="font-mono text-sm font-extrabold text-[#0B1221]">
                  {submittedTicket}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyTicket(submittedTicket)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
                >
                  <Copy className="h-3 w-3" />
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode("track")}
                  className="rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#1E38CC]"
                >
                  Track This Ticket
                </button>
                <button
                  type="button"
                  onClick={() => setSubmittedTicket(null)}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  Send Another
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {loggedIn && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                  Signed in — your name, mobile number, and registration were pre-filled for you.
                </div>
              )}

              {/* Hidden anti-spam honeypot */}
              <input
                type="text"
                name="website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                aria-hidden="true"
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/15"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Mobile No. / WhatsApp (for reply &amp; tracking) *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    maxLength={120}
                    value={replyContact}
                    onChange={(e) => setReplyContact(e.target.value)}
                    placeholder="e.g. +91 98765 43210"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/15"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as (typeof CATEGORIES)[number])
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/15"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Registration No. <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  {myRegs.length > 0 ? (
                    <select
                      value={regNo}
                      onChange={(e) => setRegNo(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-bold text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/15"
                    >
                      <option value="">General / Not exam-specific</option>
                      {myRegs.map((r) => (
                        <option key={r.regNo} value={r.regNo}>
                          {r.regNo} — {r.examCode} ({r.examTitle})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      maxLength={40}
                      value={regNo}
                      onChange={(e) => setRegNo(e.target.value)}
                      placeholder="e.g. EXM-2026-0001"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/15"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Subject *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={140}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your question or issue"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Message *
                </label>
                <textarea
                  required
                  minLength={10}
                  maxLength={2500}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share complete details — include exam code, transaction date, or UTR number if asking about a payment or refund."
                  className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/15"
                />
                <p className="mt-1 text-right text-[11px] text-slate-400">
                  {message.length} / 2500
                </p>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1E38CC] disabled:opacity-60 sm:w-auto"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Sending Message...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" /> Submit Message
                  </>
                )}
              </button>
            </form>
          )}
        </>
      )}

      {/* TAB 2: TRACK TICKET & READ ADMIN REPLY */}
      {mode === "track" && (
        <div className="space-y-5">
          <form onSubmit={handleTrack} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Reference ID *
                </label>
                <input
                  type="text"
                  required
                  value={trackTicketId}
                  onChange={(e) => setTrackTicketId(e.target.value)}
                  placeholder="e.g. SUP-2026-AB12345"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-[#0B1221] outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Mobile No. Used on Form *
                </label>
                <input
                  type="text"
                  required
                  value={trackContact}
                  onChange={(e) => setTrackContact(e.target.value)}
                  placeholder="e.g. +91 98765 43210"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none focus:border-[#2B4EFF]"
                />
              </div>
            </div>

            {trackError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
                {trackError}
              </div>
            )}

            <button
              type="submit"
              disabled={tracking}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1221] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-60 sm:w-auto"
            >
              {tracking ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking...
                </>
              ) : (
                <>
                  <Search className="h-3.5 w-3.5" /> Check Ticket Status
                </>
              )}
            </button>
          </form>

          {trackedResult && <TicketCard ticket={trackedResult} />}

          {/* Logged-in student's ticket history */}
          {loggedIn && myTickets.length > 0 && (
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Your Recent Support Tickets ({myTickets.length})
              </p>
              <div className="space-y-3">
                {myTickets.map((t) => (
                  <TicketCard key={t.ticketId} ticket={t} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TicketCard({ ticket }: { ticket: TicketView }) {
  const pill = statusPill(ticket.status);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-extrabold text-[#2B4EFF]">
            {ticket.ticketId}
          </span>
          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${pill.cls}`}>
            {pill.label}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
            {ticket.category}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
          <Clock className="h-3 w-3" /> {formatDateTime(ticket.createdAt)}
        </span>
      </div>

      <div>
        <h4 className="text-sm font-extrabold text-[#0B1221]">{ticket.subject}</h4>
        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
          {ticket.message}
        </p>
      </div>

      {ticket.adminReply ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
              <MessageSquareText className="h-3.5 w-3.5" /> Official Admin Reply
            </p>
            {ticket.repliedAt && (
              <span className="text-[10px] font-medium text-emerald-700">
                {formatDateTime(ticket.repliedAt)}
              </span>
            )}
          </div>
          <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-emerald-950">
            {ticket.adminReply}
          </p>
        </div>
      ) : (
        <p className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
          No admin reply yet. Our team will respond here once your ticket is reviewed.
        </p>
      )}
    </div>
  );
}
