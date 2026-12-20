"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Search, ShieldCheck, Upload } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { UpiPaymentPanel, type PaymentQrData } from "@/components/UpiPaymentPanel";
import { formatDateTime, formatINR, getRegistrationStatusMeta } from "@/lib/format";
import type { RegistrationStatus } from "@/lib/types";

interface LookupResult {
  registration: {
    id: string;
    regNo: string;
    status: RegistrationStatus;
    feeAmount: number;
    utrNumber?: string;
    screenshotFilename?: string;
    screenshotUploadedAt?: string;
    rejectionReason?: string;
  };
  student: {
    name: string;
    email: string;
    mobile: string;
    college?: string;
    course?: string;
  };
  exam: {
    id: string;
    title: string;
    code: string;
    examDate: string;
    durationMinutes: number;
    prizeAmount: number;
  } | null;
  payment: PaymentQrData;
}

export default function StatusReuploadPage() {
  const [regNo, setRegNo] = useState("");
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [uploadedJustNow, setUploadedJustNow] = useState(false);

  const performLookup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setUploadedJustNow(false);
    setLoading(true);
    try {
      const res = await fetch("/api/registrations/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regNo: regNo.trim(), contact: contact.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult(null);
        setError(data.error ?? "Registration not found.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while looking up registration.");
    } finally {
      setLoading(false);
    }
  };

  const canUpload =
    result &&
    (result.registration.status === "AWAITING_SCREENSHOT" ||
      result.registration.status === "REJECTED");

  const meta = result ? getRegistrationStatusMeta(result.registration.status) : null;

  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-bold text-[#2B4EFF]">
            <Upload className="h-3.5 w-3.5" />
            Missed Upload or Rejected Payment?
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#0B1221]">
            Track Registration & Re-upload Screenshot
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
            Enter your Registration No. along with your registered Email or Mobile number to check
            approval status or submit a new UPI payment screenshot.
          </p>
        </div>

        <form
          onSubmit={performLookup}
          className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Registration No. *
              </label>
              <input
                type="text"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                placeholder="e.g. EXM-2026-0001"
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-[#0B1221] outline-none focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Registered Email or Mobile *
              </label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="e.g. student@college.edu"
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B1221] outline-none focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
              />
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#1E38CC] disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Finding Registration...
              </>
            ) : (
              <>
                <Search className="h-4 w-4" /> Find My Registration
              </>
            )}
          </button>
        </form>

        {result && meta && (
          <div className="mt-8 space-y-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-[#2B4EFF]">
                      {result.registration.regNo}
                    </span>
                    <span
                      className={`rounded-full border px-3 py-0.5 text-xs font-bold ${meta.bg} ${meta.text} ${meta.border}`}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-xl font-extrabold text-[#0B1221]">
                    {result.exam?.title ?? "Exam Registration"}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {result.student.name} • {result.student.college} • Fee:{" "}
                    <strong>{formatINR(result.registration.feeAmount)}</strong>
                  </p>
                  {result.exam && (
                    <p className="mt-1 text-xs text-slate-500">
                      Exam Date: {formatDateTime(result.exam.examDate)} • {result.exam.durationMinutes} min
                    </p>
                  )}
                </div>

                {result.registration.status === "APPROVED" && (
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Login to Access Exam
                  </Link>
                )}
              </div>

              {uploadedJustNow && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  New screenshot uploaded! Status is now Pending Admin Verification.
                </div>
              )}

              {result.registration.status === "PENDING_APPROVAL" && !uploadedJustNow && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
                  Your payment screenshot has been received and is awaiting admin approval.
                  {result.registration.utrNumber && (
                    <span className="ml-1 font-mono">UTR: {result.registration.utrNumber}</span>
                  )}
                </div>
              )}

              {result.registration.screenshotFilename && result.registration.status !== "AWAITING_SCREENSHOT" && (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-bold text-slate-500">Last Uploaded Screenshot</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/uploads/${encodeURIComponent(result.registration.screenshotFilename)}?regNo=${encodeURIComponent(regNo.trim())}&contact=${encodeURIComponent(contact.trim())}`}
                    alt="Uploaded payment proof"
                    className="max-h-64 rounded-xl border border-slate-200 object-contain"
                  />
                </div>
              )}
            </div>

            {canUpload && (
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                <h3 className="mb-4 text-lg font-extrabold text-[#0B1221]">
                  {result.registration.status === "REJECTED"
                    ? "Re-upload Fresh Payment Screenshot"
                    : "Complete Your Payment & Upload Screenshot"}
                </h3>
                <UpiPaymentPanel
                  registrationId={result.registration.id}
                  regNo={result.registration.regNo}
                  examTitle={result.exam?.title ?? "Competitive Exam"}
                  payment={result.payment}
                  rejectionReason={result.registration.rejectionReason}
                  lookupCredentials={{ regNo: regNo.trim(), contact: contact.trim() }}
                  onSuccess={() => {
                    setUploadedJustNow(true);
                    performLookup();
                  }}
                />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
