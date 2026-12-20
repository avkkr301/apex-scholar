"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Trophy,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { UpiPaymentPanel, type PaymentQrData } from "@/components/UpiPaymentPanel";
import { formatDateTime, formatINR } from "@/lib/format";
import type { PublicExam } from "@/lib/types";

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedExamId = searchParams.get("examId") ?? "";

  const [exams, setExams] = useState<PublicExam[]>([]);
  const [loadingExams, setLoadingExams] = useState(true);
  const [step, setStep] = useState<"form" | "payment" | "submitted" | "later" | "account_created">(
    "form"
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    mobile: "",
    password: "",
    dob: "",
    gender: "Male",
    college: "",
    course: "B.Tech",
    branch: "",
    yearSemester: "1st Year",
    rollNo: "",
    city: "",
    state: "",
    examId: preselectedExamId,
  });

  const [regResult, setRegResult] = useState<{
    registrationId: string;
    regNo: string;
    examTitle: string;
    payment: PaymentQrData;
  } | null>(null);

  useEffect(() => {
    fetch("/api/public/overview", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const list: PublicExam[] = d.exams ?? [];
        setExams(list);
        setForm((prev) => ({
          ...prev,
          examId:
            prev.examId && list.some((e) => e.id === prev.examId) ? prev.examId : "",
        }));
      })
      .catch(() => {})
      .finally(() => setLoadingExams(false));
  }, []);

  const selectedExam = exams.find((e) => e.id === form.examId);

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Please check your details and try again.");
        return;
      }
      if (data.registration && data.exam && data.payment) {
        setRegResult({
          registrationId: data.registration.id,
          regNo: data.registration.regNo,
          examTitle: data.exam.title,
          payment: data.payment,
        });
        setStep("payment");
      } else {
        setStep("account_created");
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0B1221]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
            </Link>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0B1221] sm:text-3xl">
              Student Registration & UPI Fee Payment
            </h1>
          </div>
          <Link
            href="/status"
            className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100"
          >
            Already filled form? Re-upload Screenshot
          </Link>
        </div>

        {/* Step Indicator */}
        {step !== "account_created" && (
          <div className="mb-8 grid grid-cols-3 gap-3">
            {[
              { id: "form", num: 1, label: "Student & Exam Details" },
              { id: "payment", num: 2, label: "Pay via UPI QR & Upload" },
              { id: "submitted", num: 3, label: "Admin Verification" },
            ].map((s) => {
              const active =
                (s.id === "form" && step === "form") ||
                (s.id === "payment" && step === "payment") ||
                (s.id === "submitted" && (step === "submitted" || step === "later"));
              const done =
                (s.id === "form" && step !== "form") ||
                (s.id === "payment" && (step === "submitted" || step === "later"));

              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-xs font-bold ${
                    active
                      ? "border-[#2B4EFF] bg-indigo-50 text-[#2B4EFF]"
                      : done
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-400"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                      active
                        ? "bg-[#2B4EFF] text-white"
                        : done
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {done ? "✓" : s.num}
                  </span>
                  <span className="truncate">{s.label}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* STEP 1: FULL COLLEGE STUDENT FORM */}
        {step === "form" && (
          <form
            onSubmit={handleSubmitForm}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#2B4EFF]">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-[#0B1221]">
                  College Student Registration Form
                </h2>
                <p className="text-xs text-slate-500">
                  Fill all academic and contact details carefully. Choosing an exam is optional — you can add one anytime later.
                </p>
              </div>
            </div>

            {/* Select Competitive Exam (Optional) */}
            <div className="mt-6">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  1. Choose Competitive Exam{" "}
                  <span className="font-semibold normal-case text-slate-400">(Optional)</span>
                </label>
                {form.examId && (
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, examId: "" }))}
                    className="text-xs font-bold text-[#2B4EFF] hover:underline"
                  >
                    Clear selection (register later)
                  </button>
                )}
              </div>
              <p className="mb-3 text-xs text-slate-500">
                Select an exam to proceed straight to UPI payment, or leave unselected to create your student account now.
              </p>
              {loadingExams ? (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 p-4 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading upcoming exams...
                </div>
              ) : exams.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
                  No exams are open right now. You can still create your student account and register when new exams are announced.
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {exams.map((exam) => {
                    const selected = form.examId === exam.id;
                    return (
                      <button
                        type="button"
                        key={exam.id}
                        aria-pressed={selected}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            examId: f.examId === exam.id ? "" : exam.id,
                          }))
                        }
                        className={`rounded-2xl border p-4 text-left transition ${
                          selected
                            ? "border-[#2B4EFF] bg-indigo-50/70 ring-2 ring-[#2B4EFF]/20"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#2B4EFF]">
                            {exam.code}
                          </span>
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                            <Trophy className="mr-0.5 inline h-2.5 w-2.5" />
                            {formatINR(exam.prizeAmount)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-extrabold text-[#0B1221]">{exam.title}</p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {formatDateTime(exam.examDate)} • {exam.durationMinutes} min
                        </p>
                        <p className="mt-2 text-base font-extrabold text-[#0B1221]">
                          Fee: {formatINR(exam.fee)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Personal Details */}
            <div className="mt-8">
              <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                2. Personal & Account Details
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Full Name *"
                  value={form.name}
                  onChange={(v) => setForm((f) => ({ ...f, name: v }))}
                  placeholder="Enter full name as on college ID"
                  required
                />
                <Input
                  label="Email Address *"
                  type="email"
                  value={form.email}
                  onChange={(v) => setForm((f) => ({ ...f, email: v }))}
                  placeholder="student@college.edu"
                  required
                />
                <Input
                  label="Mobile Number (10 digits) *"
                  type="tel"
                  value={form.mobile}
                  onChange={(v) => setForm((f) => ({ ...f, mobile: v.replace(/\D/g, "").slice(0, 10) }))}
                  placeholder="9876543210"
                  required
                />
                <Input
                  label="Create Login Password *"
                  type="password"
                  value={form.password}
                  onChange={(v) => setForm((f) => ({ ...f, password: v }))}
                  placeholder="Minimum 6 characters"
                  required
                />
                <Input
                  label="Date of Birth *"
                  type="date"
                  value={form.dob}
                  onChange={(v) => setForm((f) => ({ ...f, dob: v }))}
                  required
                />
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Gender <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
              </div>
            </div>

            {/* College / Academic Details */}
            <div className="mt-8">
              <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                3. College & Academic Information
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input
                    label="College / University Name *"
                    value={form.college}
                    onChange={(v) => setForm((f) => ({ ...f, college: v }))}
                    placeholder="e.g. IIT Bombay / MIT-WPU / Pune University"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Course / Degree <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={form.course}
                    onChange={(e) => setForm((f) => ({ ...f, course: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
                  >
                    <option value="B.Tech">B.Tech / B.E.</option>
                    <option value="BCA">BCA</option>
                    <option value="B.Sc">B.Sc</option>
                    <option value="B.Com">B.Com</option>
                    <option value="BBA">BBA</option>
                    <option value="M.Tech">M.Tech / M.E.</option>
                    <option value="MCA">MCA</option>
                    <option value="MBA">MBA</option>
                    <option value="Other">Other Degree</option>
                  </select>
                </div>
                <Input
                  label="Branch / Stream *"
                  value={form.branch}
                  onChange={(v) => setForm((f) => ({ ...f, branch: v }))}
                  placeholder="e.g. Computer Science, Mechanical, Finance"
                  required
                />
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Current Year / Semester <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={form.yearSemester}
                    onChange={(e) => setForm((f) => ({ ...f, yearSemester: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
                  >
                    <option value="1st Year / Sem 1-2">1st Year / Sem 1-2</option>
                    <option value="2nd Year / Sem 3-4">2nd Year / Sem 3-4</option>
                    <option value="3rd Year / Sem 5-6">3rd Year / Sem 5-6</option>
                    <option value="4th Year / Sem 7-8">4th Year / Sem 7-8</option>
                    <option value="Postgraduate">Postgraduate</option>
                    <option value="Recent Graduate">Recent Graduate</option>
                  </select>
                </div>
                <Input
                  label="College Roll No. / Enrollment ID *"
                  value={form.rollNo}
                  onChange={(v) => setForm((f) => ({ ...f, rollNo: v }))}
                  placeholder="e.g. BT23CSE042"
                  required
                />
                <Input
                  label="City *"
                  value={form.city}
                  onChange={(v) => setForm((f) => ({ ...f, city: v }))}
                  placeholder="e.g. Pune"
                  required
                />
                <Input
                  label="State *"
                  value={form.state}
                  onChange={(v) => setForm((f) => ({ ...f, state: v }))}
                  placeholder="e.g. Maharashtra"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedExam ? "Selected Exam Fee" : "Selected Exam"}
                </p>
                <p className="text-2xl font-extrabold text-[#0B1221]">
                  {selectedExam ? formatINR(selectedExam.fee) : "None (Optional)"}
                </p>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1E38CC] disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />{" "}
                    {selectedExam
                      ? "Generating Reg. No. & UPI QR..."
                      : "Creating Student Account..."}
                  </>
                ) : (
                  <>
                    {selectedExam ? "Proceed to UPI QR Payment" : "Create Student Account"}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* ACCOUNT CREATED WITHOUT EXAM */}
        {step === "account_created" && (
          <div className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm sm:p-12">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="mt-5 text-2xl font-extrabold text-[#0B1221]">
              Student Account Created!
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
              Your account is ready and you are signed in. Whenever you are ready, open your
              Student Dashboard to choose an exam and complete UPI fee payment.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="rounded-xl bg-[#2B4EFF] px-6 py-3 text-sm font-bold text-white hover:bg-[#1E38CC]"
              >
                Go to My Student Dashboard
              </button>
              <Link
                href="/"
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Browse Upcoming Exams
              </Link>
            </div>
          </div>
        )}

        {/* STEP 2: UPI QR PAYMENT + CONFIRM + SCREENSHOT UPLOAD */}
        {step === "payment" && regResult && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <div className="flex items-center gap-2.5 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                Registration Created! Your Registration No.:
              </div>
              <span className="rounded-lg bg-white px-3 py-1 font-mono text-base font-extrabold text-[#2B4EFF] shadow-sm">
                {regResult.regNo}
              </span>
            </div>

            <UpiPaymentPanel
              registrationId={regResult.registrationId}
              regNo={regResult.regNo}
              examTitle={regResult.examTitle}
              payment={regResult.payment}
              onSuccess={() => {
                setStep("submitted");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onUploadLater={() => {
                setStep("later");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          </div>
        )}

        {/* STEP 3A: SCREENSHOT SUBMITTED */}
        {step === "submitted" && regResult && (
          <div className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm sm:p-12">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="mt-5 text-2xl font-extrabold text-[#0B1221]">
              Payment Screenshot Submitted!
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
              Your payment proof for <strong>{regResult.examTitle}</strong> has been sent to the
              Admin Portal for verification. Once approved, the upcoming exam will automatically
              appear in your Student Dashboard.
            </p>
            <div className="mx-auto mt-6 inline-block rounded-2xl border border-slate-200 bg-slate-50 px-6 py-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Save Your Registration No.
              </p>
              <p className="font-mono text-xl font-extrabold text-[#2B4EFF]">{regResult.regNo}</p>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="rounded-xl bg-[#2B4EFF] px-6 py-3 text-sm font-bold text-white hover:bg-[#1E38CC]"
              >
                Go to My Student Dashboard
              </button>
              <Link
                href="/status"
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Track Status
              </Link>
            </div>
          </div>
        )}

        {/* STEP 3B: SAVED FOR LATER UPLOAD */}
        {step === "later" && regResult && (
          <div className="rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm sm:p-12">
            <h2 className="text-2xl font-extrabold text-[#0B1221]">
              Registration Saved — Upload Screenshot Anytime
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
              No worries! Your seat request is saved with status{" "}
              <strong>Screenshot Pending</strong>. Whenever you finish paying via UPI, come back
              to your Dashboard or the <strong>Re-upload Screenshot</strong> page to submit proof.
            </p>
            <div className="mx-auto mt-6 inline-block rounded-2xl border border-indigo-200 bg-indigo-50 px-6 py-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                Your Registration No.
              </p>
              <p className="font-mono text-xl font-extrabold text-[#2B4EFF]">{regResult.regNo}</p>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="rounded-xl bg-[#2B4EFF] px-6 py-3 text-sm font-bold text-white hover:bg-[#1E38CC]"
              >
                Open Student Dashboard
              </button>
              <Link
                href="/status"
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Re-upload Screenshot Page
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Input({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-bold text-slate-700">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
      />
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F8FC] flex items-center justify-center text-sm font-semibold text-slate-600">
          Loading registration form...
        </div>
      }
    >
      <RegisterContent />
    </Suspense>
  );
}
