import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  EyeOff,
  FileCheck2,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  Upload,
  UserPlus,
  Zap,
} from "lucide-react";
import { getSettings, listExams, listQuestions, listRegistrations, listResults, listUsers } from "@/lib/repo";
import { formatDateTime, formatINR, getExamStatusMeta } from "@/lib/format";
import { Navbar } from "@/components/Navbar";

async function LandingContent() {
  await connection();
  const [settings, allExams, allQuestions, allRegs, allResults, allUsers] = await Promise.all([
    getSettings(),
    listExams(),
    listQuestions(),
    listRegistrations(),
    listResults(),
    listUsers(),
  ]);

  const exams = allExams
    .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED")
    .sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime())
    .map((exam) => {
      const qs = allQuestions.filter((q) => q.examId === exam.id);
      const totalMarks = qs.reduce((s, q) => s + q.marks, 0);
      const regCount = allRegs.filter((r) => r.examId === exam.id).length;
      const topper = exam.resultsPublished
        ? allResults.find((r) => r.examId === exam.id && r.rank === 1)
        : undefined;
      return { ...exam, questionCount: qs.length, totalMarks, regCount, topper };
    });

  const totalStudents = allUsers.filter((u) => u.role === "student").length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FC]">
      {/* Announcement Strip */}
      {settings.announcement && (
        <div className="bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 px-4 py-2 text-center text-xs font-extrabold tracking-wide text-[#0B1221]">
          <span className="inline-flex items-center gap-1.5">
            <Trophy className="h-3.5 w-3.5" />
            {settings.announcement}
          </span>
        </div>
      )}

      <Navbar siteName={settings.siteName} transparent />

      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-[#0B1221] text-white">
        <div className="hero-grid-bg pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-[#2B4EFF]/25 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-0 h-[300px] w-[400px] rounded-full bg-amber-500/15 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1.5 text-xs font-bold text-amber-300">
                <Trophy className="h-4 w-4" />
                Topper Prize: {formatINR(settings.topperPrizeAmount)} Cash Every Exam
              </div>

              <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                {settings.heroTitle}
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                {settings.heroSubtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#2B4EFF]/30 transition hover:bg-[#1E38CC]"
                >
                  Register for Upcoming Exam
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/status"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  <Upload className="h-4 w-4 text-amber-400" />
                  Missed Screenshot? Re-upload
                </Link>
              </div>

              <div className="mt-10 grid max-w-xl grid-cols-3 gap-4 border-t border-white/10 pt-7">
                <div>
                  <p className="text-2xl font-extrabold text-amber-400 sm:text-3xl">
                    {formatINR(settings.topperPrizeAmount)}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-400">Rank #1 Cash Prize</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-white sm:text-3xl">
                    {exams.length}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-400">Scheduled Exams</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-emerald-400 sm:text-3xl">
                    100%
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-400">Proctored Fairness</p>
                </div>
              </div>
            </div>

            {/* Right: Topper Prize Spotlight Card */}
            <div className="lg:col-span-5">
              <div className="relative rounded-3xl border border-white/15 bg-gradient-to-b from-slate-800/80 to-slate-900/90 p-6 shadow-2xl backdrop-blur-sm sm:p-8">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
                    <Sparkles className="h-3.5 w-3.5" /> Grand Scholarship Reward
                  </span>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    {totalStudents}+ Joined
                  </span>
                </div>

                <div className="mt-6 flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-600 text-[#0B1221] shadow-lg shadow-amber-500/25">
                    <Trophy className="h-9 w-9" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Every Exam Topper Gets
                    </p>
                    <p className="text-4xl font-extrabold tracking-tight text-white">
                      {formatINR(settings.topperPrizeAmount)}
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-slate-300">
                  {settings.prizeDescription}
                </p>

                <div className="mt-6 space-y-2.5 border-t border-white/10 pt-5 text-xs text-slate-300">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    Pay easily via Google Pay, PhonePe, Paytm or any UPI QR app
                  </div>
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    Admin approves payment proof before unlocking exam access
                  </div>
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    Strict fullscreen anti-cheat — zero AI or Google searching
                  </div>
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    Permanent rank card, stats & full answer key saved forever
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* UPCOMING EXAMS GRID */}
      <section id="exams" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
              Official Exam Schedule
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-[#0B1221]">
              Upcoming Competitive Exams
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Choose your exam, register with your college details, scan the admin UPI QR to pay,
              and get approved to compete for the {formatINR(settings.topperPrizeAmount)} topper prize.
            </p>
          </div>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2B4EFF] hover:underline"
          >
            Start Registration <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {exams.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No exams scheduled yet. Check back soon or add one from the Admin Portal.
            </div>
          ) : (
            exams.map((exam) => {
              const meta = getExamStatusMeta(exam.status);
              return (
                <article
                  key={exam.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-[#2B4EFF]/40 hover:shadow-lg"
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
                      <span className="font-mono text-xs font-bold text-slate-600">
                        {exam.code}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.bg} ${meta.text} ${meta.border}`}
                      >
                        {exam.status === "LIVE" && (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        )}
                        {meta.label}
                      </span>
                    </div>

                    <div className="p-6">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#2B4EFF]">
                        {exam.category}
                      </p>
                      <h3 className="mt-1.5 text-xl font-extrabold leading-snug text-[#0B1221]">
                        {exam.title}
                      </h3>
                      <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                        {exam.description}
                      </p>

                      {/* Prize Banner inside Card */}
                      <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5">
                        <Trophy className="h-5 w-5 shrink-0 text-amber-600" />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-amber-900">
                            Topper Prize: {formatINR(exam.prizeAmount)}
                          </p>
                          <p className="truncate text-[11px] text-amber-800/80">
                            {exam.prizeDetails}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 grid grid-cols-2 gap-3 text-xs text-slate-600">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-slate-400" />
                          <span className="font-semibold text-[#0B1221]">
                            {formatDateTime(exam.examDate)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-slate-400" />
                          <span className="font-semibold text-[#0B1221]">
                            {exam.durationMinutes} Minutes
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <FileCheck2 className="h-4 w-4 text-slate-400" />
                          <span>
                            {exam.questionCount} MCQs • {exam.totalMarks} Marks
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-slate-400" />
                          <span>
                            {exam.negativeMarks > 0
                              ? `−${exam.negativeMarks} Neg. Marks`
                              : "No Negative Marks"}
                          </span>
                        </div>
                      </div>

                      {exam.topper && (
                        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                          <strong>Published Topper:</strong> {exam.topper.studentName} ({exam.topper.score}/{exam.topper.totalMarks})
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-6 py-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Exam Fee
                      </p>
                      <p className="text-xl font-extrabold text-[#0B1221]">
                        {formatINR(exam.fee)}
                      </p>
                    </div>
                    <Link
                      href={`/register?examId=${exam.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-4 py-2.5 text-xs font-bold text-white transition group-hover:bg-[#2B4EFF]"
                    >
                      Register & Pay
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
              Simple Transparent Flow
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-[#0B1221]">
              How Registration & Exams Work
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                step: "01",
                icon: UserPlus,
                title: "Student Signup",
                desc: "Enter your college details, course, roll no., and choose your exam.",
              },
              {
                step: "02",
                icon: QrCode,
                title: "Scan UPI QR",
                desc: "Pay the fee via Google Pay, PhonePe, Paytm, or any UPI app.",
              },
              {
                step: "03",
                icon: Upload,
                title: "Upload Screenshot",
                desc: "Confirm payment & upload proof. Missed it? Re-upload anytime via Reg. No.",
              },
              {
                step: "04",
                icon: ShieldCheck,
                title: "Admin Approval",
                desc: "Verified students immediately see their upcoming exam on their dashboard.",
              },
              {
                step: "05",
                icon: Award,
                title: "Exam & Results",
                desc: "Auto-graded results, rank, answer key & ₹10,000 topper prize stay forever.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200 bg-[#F7F8FC] p-5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2B4EFF] text-white">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-xs font-extrabold text-slate-400">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="mt-4 text-sm font-extrabold text-[#0B1221]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* STRICT ANTI-CHEAT SECTION */}
      <section id="rules" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl bg-[#0B1221] text-white shadow-xl">
          <div className="grid gap-8 p-8 sm:p-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-rose-400/40 bg-rose-500/15 px-3.5 py-1 text-xs font-bold text-rose-300">
                <ShieldAlert className="h-3.5 w-3.5" />
                Zero-Tolerance Fair Exam Engine
              </div>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight">
                Strict Anti-Cheat & No-AI Protection
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                To protect the integrity of the {formatINR(settings.topperPrizeAmount)} topper
                prize, our exam arena actively enforces browser lockdown, fullscreen monitoring,
                and real-time violation tracking. Every attempt logs violations directly for
                admin audit.
              </p>

              <div className="mt-6 grid grid-cols-2 gap-3 text-xs">
                {[
                  { icon: Lock, label: "Mandatory Fullscreen Lock" },
                  { icon: EyeOff, label: "Tab-Switch & Blur Strikes" },
                  { icon: Zap, label: "Auto-Submit on Violation" },
                  { icon: Clock, label: "Server-Synced Countdown" },
                ].map((f) => (
                  <div
                    key={f.label}
                    className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 font-semibold text-slate-100"
                  >
                    <f.icon className="h-4 w-4 text-amber-400" />
                    {f.label}
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Official Exam Rules (Admin Controlled)
                </p>
                <ul className="mt-4 space-y-3 text-sm text-slate-200">
                  {settings.rules.map((rule, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2B4EFF] font-mono text-[10px] font-bold text-white">
                        {idx + 1}
                      </span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* RE-UPLOAD BANNER */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl border border-indigo-200 bg-indigo-50/70 p-6 sm:p-8">
          <div className="max-w-2xl">
            <h3 className="text-xl font-extrabold text-[#0B1221]">
              Missed uploading your payment screenshot or got rejected?
            </h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Use your Registration No. (e.g. <span className="font-mono font-semibold">EXM-2026-0001</span>)
              and email/mobile to instantly check approval status or re-upload a fresh UPI receipt.
            </p>
          </div>
          <Link
            href="/status"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1E38CC]"
          >
            <Upload className="h-4 w-4" />
            Check Status / Re-upload
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div>
            <p className="font-bold text-[#0B1221]">{settings.siteName}</p>
            <p className="mt-0.5">{settings.tagline}</p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <span>{settings.contactEmail}</span>
            <span>{settings.contactPhone}</span>
            <Link href="/status" className="font-semibold text-[#2B4EFF] hover:underline">
              Re-upload Screenshot
            </Link>
            <Link href="/admin" className="font-semibold text-slate-700 hover:underline">
              Admin Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B1221] flex items-center justify-center text-white text-sm font-semibold">
          Loading Apex Scholar Arena...
        </div>
      }
    >
      <LandingContent />
    </Suspense>
  );
}
