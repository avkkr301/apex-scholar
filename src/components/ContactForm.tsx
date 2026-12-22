"use client";

import { useState } from "react";
import { CheckCircle2, Copy, Loader2, Send } from "lucide-react";

const CATEGORIES = [
  "Payment / Screenshot Issue",
  "Exam & Technical Help",
  "Refund Request",
  "Result / Rank Query",
  "Account / Profile Help",
  "Privacy / Data Deletion",
  "General Inquiry",
] as const;

export function ContactForm() {
  const [name, setName] = useState("");
  const [replyContact, setReplyContact] = useState("");
  const [regNo, setRegNo] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("Payment / Screenshot Issue");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // honeypot

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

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
      setName("");
      setReplyContact("");
      setRegNo("");
      setSubject("");
      setMessage("");
      setWebsite("");
    } catch {
      setError("Network error while submitting your message. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyTicket = async () => {
    if (!submittedTicket) return;
    try {
      await navigator.clipboard.writeText(submittedTicket);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (submittedTicket) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-lg font-extrabold text-[#0B1221]">Message Sent Successfully!</h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-600">
            Your request has been saved directly in our admin portal. Our team reviews every
            submission within <strong>24–48 business hours</strong> (priority during exam days).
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
            onClick={handleCopyTicket}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
          >
            <Copy className="h-3 w-3" />
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setSubmittedTicket(null)}
            className="rounded-xl bg-[#0B1221] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800"
          >
            Send Another Message
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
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
            Mobile No. / WhatsApp (for reply) *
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
            onChange={(e) => setCategory(e.target.value as (typeof CATEGORIES)[number])}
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
          <input
            type="text"
            maxLength={40}
            value={regNo}
            onChange={(e) => setRegNo(e.target.value)}
            placeholder="e.g. EXM-2026-0001"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/15"
          />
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
  );
}
