"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Loader2,
  Lock,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { UpiPaymentPanel, type PaymentQrData } from "@/components/UpiPaymentPanel";
import { ResultReviewCard } from "@/components/ResultReviewCard";
import {
  formatDateTime,
  formatINR,
  getExamStatusMeta,
  getRegistrationStatusMeta,
} from "@/lib/format";
import type {
  AttemptStatus,
  Exam,
  ExamResult,
  RegistrationStatus,
  SafeUser,
} from "@/lib/types";

interface DashboardReg {
  id: string;
  regNo: string;
  examId: string;
  feeAmount: number;
  status: RegistrationStatus;
  paymentConfirmed: boolean;
  utrNumber?: string;
  screenshotFilename?: string;
  rejectionReason?: string;
  createdAt: string;
  exam: (Exam & { questionCount: number; totalMarks: number }) | null;
  attempt: {
    id: string;
    status: AttemptStatus;
    startedAt: string;
    expiresAt: string;
    submittedAt?: string;
    tabSwitchCount: number;
    violationCount: number;
  } | null;
  resultAvailable: boolean;
  payment: PaymentQrData | null;
}

interface DashboardData {
  user: SafeUser;
  settings: {
    siteName: string;
    upiPayeeName: string;
    topperPrizeAmount: number;
    contactEmail: string;
  };
  registrations: DashboardReg[];
  approvedExams: DashboardReg[];
  results: (ExamResult & {
    examTitle: string;
    examCode: string;
    examDate: string;
    prizeAmount: number;
    topperName: string | null;
    topperScore: number | null;
  })[];
  availableExams: (Exam & { questionCount: number; totalMarks: number })[];
}

export default function StudentDashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"exams" | "payments" | "results" | "more">("exams");
  const [uploadTarget, setUploadTarget] = useState<DashboardReg | null>(null);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/student/dashboard", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const json: DashboardData = await res.json();
      if (json.user?.role === "admin") {
        router.push("/admin");
        return;
      }
      setData(json);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  };

  const handleEnrollAnother = async (examId: string) => {
    setEnrollingId(examId);
    try {
      const res = await fetch("/api/student/register-exam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast(json.error ?? "Could not register for exam.");
        return;
      }
      setToast(`Registered! Your Reg. No. is ${json.registration.regNo}. Please upload UPI payment proof.`);
      await loadDashboard();
      setActiveTab("payments");
    } finally {
      setEnrollingId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-[#F7F8FC]">
        <Navbar />
        <div className="flex h-[65vh] items-center justify-center gap-2 text-sm font-semibold text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#2B4EFF]" />
          Loading your student dashboard...
        </div>
      </div>
    );
  }

  if (!data) return null;

  const actionNeededCount = data.registrations.filter(
    (r) => r.status === "AWAITING_SCREENSHOT" || r.status === "REJECTED"
  ).length;

  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <Navbar siteName={data.settings.siteName} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Student Header Card */}
        <div className="overflow-hidden rounded-3xl bg-[#0B1221] p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B4EFF] to-[#1E38CC] text-white">
                <GraduationCap className="h-7 w-7" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Student Portal
                </p>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Welcome, {data.user.name}
                </h1>
                <p className="mt-1 text-xs text-slate-300">
                  {data.user.college} • {data.user.course} ({data.user.branch}) • Roll:{" "}
                  <span className="font-mono text-white">{data.user.rollNo}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadDashboard}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                <LogOut className="h-3.5 w-3.5" /> Logout
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <p className="text-[11px] text-slate-400">Approved Exams</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-400">
                {data.approvedExams.length}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <p className="text-[11px] text-slate-400">Published Results</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-400">{data.results.length}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <p className="text-[11px] text-slate-400">Total Registrations</p>
              <p className="mt-1 text-2xl font-extrabold text-white">{data.registrations.length}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <p className="text-[11px] text-slate-400">Action Needed</p>
              <p
                className={`mt-1 text-2xl font-extrabold ${
                  actionNeededCount > 0 ? "text-rose-400" : "text-slate-300"
                }`}
              >
                {actionNeededCount}
              </p>
            </div>
          </div>
        </div>

        {toast && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {actionNeededCount > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm text-amber-900">
            <div className="flex items-center gap-2.5 font-semibold">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <span>
                You have {actionNeededCount} registration(s) awaiting screenshot upload or
                re-upload after rejection.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("payments")}
              className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
            >
              Upload Screenshot Now
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: "exams", label: `My Approved Exams (${data.approvedExams.length})`, icon: ShieldCheck },
            { id: "payments", label: `Payments & Status (${data.registrations.length})`, icon: Upload },
            { id: "results", label: `Permanent Results (${data.results.length})`, icon: Award },
            {
              id: "more",
              label:
                data.registrations.length === 0
                  ? `Register for Exam (${data.availableExams.length})`
                  : `Add Another Exam (${data.availableExams.length})`,
              icon: Plus,
            },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                  active
                    ? "bg-[#2B4EFF] text-white shadow-sm"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                <tab.icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: ONLY APPROVED UPCOMING / LIVE EXAMS */}
        {activeTab === "exams" && (
          <section className="mt-6">
            {data.approvedExams.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
                <Lock className="mx-auto h-10 w-10 text-slate-300" />
                <h2 className="mt-3 text-lg font-extrabold text-[#0B1221]">
                  {data.registrations.length === 0
                    ? "Register for an Exam to Get Started"
                    : "No Approved Exams Yet"}
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500">
                  {data.registrations.length === 0 ? (
                    <>
                      Choosing an exam is optional at signup, but{" "}
                      <strong>exam registration and approved UPI payment are required</strong> to
                      take part in any exam.
                    </>
                  ) : (
                    <>
                      Upcoming exams appear here{" "}
                      <strong>only after admin approves your UPI payment screenshot</strong>. Check
                      your Payments & Status tab to upload or track verification.
                    </>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTab(data.registrations.length === 0 ? "more" : "payments")
                  }
                  className="mt-5 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1E38CC]"
                >
                  {data.registrations.length === 0 ? "Browse & Register for Exam" : "Check Payment Status"}
                </button>
              </div>
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                {data.approvedExams.map((reg) => {
                  const exam = reg.exam!;
                  const examMeta = getExamStatusMeta(exam.status);
                  const attempted = reg.attempt && reg.attempt.status !== "IN_PROGRESS";
                  const inProgress = reg.attempt && reg.attempt.status === "IN_PROGRESS";

                  return (
                    <div
                      key={reg.id}
                      className="flex flex-col justify-between rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Payment Approved
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${examMeta.bg} ${examMeta.text} ${examMeta.border}`}
                          >
                            {examMeta.label}
                          </span>
                        </div>

                        <p className="mt-3 font-mono text-xs font-bold text-[#2B4EFF]">
                          Reg No: {reg.regNo}
                        </p>
                        <h3 className="mt-1 text-xl font-extrabold text-[#0B1221]">{exam.title}</h3>

                        <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs text-slate-600">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            <span>{formatDateTime(exam.examDate)}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            <span>{exam.durationMinutes} min timer</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Trophy className="h-3.5 w-3.5 text-amber-500" />
                            <span className="font-bold text-amber-700">
                              Topper: {formatINR(exam.prizeAmount)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 text-rose-500" />
                            <span>Max {exam.maxTabSwitches} tab strikes</span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-6 border-t border-slate-100 pt-4">
                        {reg.resultAvailable ? (
                          <button
                            type="button"
                            onClick={() => setActiveTab("results")}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-bold text-white hover:bg-amber-600"
                          >
                            <Trophy className="h-4 w-4" /> View Published Result & Rank
                          </button>
                        ) : attempted ? (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-xs font-semibold text-slate-700">
                            Exam Submitted ({reg.attempt!.status.replaceAll("_", " ")}). Waiting for
                            admin to publish official results.
                          </div>
                        ) : inProgress ? (
                          <Link
                            href={`/exam/${exam.id}`}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700"
                          >
                            <Play className="h-4 w-4" /> Resume Live Exam
                          </Link>
                        ) : exam.status === "LIVE" ? (
                          <Link
                            href={`/exam/${exam.id}`}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#1E38CC]"
                          >
                            <Play className="h-4 w-4" /> Launch Proctored Fullscreen Exam
                          </Link>
                        ) : exam.status === "UPCOMING" ? (
                          <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-center text-xs font-semibold text-indigo-800">
                            Confirmed & Approved! Button unlocks automatically when admin sets exam LIVE.
                          </div>
                        ) : (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-xs font-semibold text-slate-500">
                            Exam closed.
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: ALL REGISTRATIONS & PAYMENT SCREENSHOT UPLOAD / RE-UPLOAD */}
        {activeTab === "payments" && (
          <section className="mt-6 space-y-4">
            {data.registrations.map((reg) => {
              const meta = getRegistrationStatusMeta(reg.status);
              const needsUpload =
                reg.status === "AWAITING_SCREENSHOT" || reg.status === "REJECTED";
              return (
                <div
                  key={reg.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-[#2B4EFF]">
                          {reg.regNo}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${meta.bg} ${meta.text} ${meta.border}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-extrabold text-[#0B1221]">
                        {reg.exam?.title ?? "Exam"}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Fee: <strong>{formatINR(reg.feeAmount)}</strong>
                        {reg.utrNumber && (
                          <span className="ml-2 font-mono">• UTR: {reg.utrNumber}</span>
                        )}
                      </p>
                      {reg.rejectionReason && (
                        <p className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                          Admin Note: {reg.rejectionReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {reg.screenshotFilename && (
                        <a
                          href={`/api/uploads/${encodeURIComponent(reg.screenshotFilename)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          View Receipt
                        </a>
                      )}
                      {needsUpload && (
                        <button
                          type="button"
                          onClick={() => setUploadTarget(reg)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E38CC]"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {reg.status === "REJECTED"
                            ? "Re-upload Screenshot"
                            : "Pay & Upload Screenshot"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* TAB 3: PERMANENT RESULTS & FULL ANSWER KEY REVIEW */}
        {activeTab === "results" && (
          <section className="mt-6 space-y-6">
            {data.results.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
                <Trophy className="mx-auto h-10 w-10 text-slate-300" />
                <h2 className="mt-3 text-lg font-extrabold text-[#0B1221]">
                  No Published Results Yet
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500">
                  Once you finish an exam and the admin publishes the results, your score, rank,
                  correct/wrong stats, and complete question-by-question answer review will stay
                  saved permanently here.
                </p>
              </div>
            ) : (
              data.results.map((res) => (
                <ResultReviewCard key={res.id} result={res} />
              ))
            )}
          </section>
        )}

        {/* TAB 4: REGISTER FOR ADDITIONAL UPCOMING EXAMS */}
        {activeTab === "more" && (
          <section className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {data.availableExams.length === 0 ? (
              <div className="col-span-full rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                You are already registered for all available upcoming exams!
              </div>
            ) : (
              data.availableExams.map((exam) => (
                <div
                  key={exam.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div>
                    <span className="font-mono text-xs font-bold text-[#2B4EFF]">{exam.code}</span>
                    <h3 className="mt-1 text-lg font-extrabold text-[#0B1221]">{exam.title}</h3>
                    <p className="mt-1.5 text-xs text-slate-500">
                      {formatDateTime(exam.examDate)} • {exam.durationMinutes} min
                      {exam.questionCount > 0 ? ` • ${exam.questionCount} MCQs` : ""}
                    </p>
                    <p className="mt-3 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
                      <Trophy className="h-3.5 w-3.5" /> Topper Prize: {formatINR(exam.prizeAmount)}
                    </p>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <span className="text-lg font-extrabold text-[#0B1221]">
                      {formatINR(exam.fee)}
                    </span>
                    <button
                      type="button"
                      disabled={enrollingId === exam.id}
                      onClick={() => handleEnrollAnother(exam.id)}
                      className="rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-50"
                    >
                      {enrollingId === exam.id ? "Enrolling..." : "Register Now"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}
      </main>

      {/* UPLOAD / RE-UPLOAD MODAL */}
      {uploadTarget && uploadTarget.payment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/70 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-extrabold text-[#0B1221]">
                  {uploadTarget.status === "REJECTED"
                    ? "Re-upload Payment Screenshot"
                    : "Complete UPI Payment & Upload Screenshot"}
                </h2>
                <p className="font-mono text-xs text-[#2B4EFF]">
                  Registration No.: {uploadTarget.regNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadTarget(null)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <UpiPaymentPanel
              registrationId={uploadTarget.id}
              regNo={uploadTarget.regNo}
              examTitle={uploadTarget.exam?.title ?? "Competitive Exam"}
              payment={uploadTarget.payment}
              rejectionReason={uploadTarget.rejectionReason}
              onSuccess={() => {
                setUploadTarget(null);
                setToast("Screenshot submitted! Admin will verify and approve your exam shortly.");
                loadDashboard();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
