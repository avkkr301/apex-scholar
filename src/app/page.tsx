import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  EyeOff,
  FileCheck2,
  Flame,
  GraduationCap,
  Lock,
  Medal,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Upload,
  Users,
  Zap,
} from "lucide-react";
import {
  countStudents,
  getSettings,
  listExams,
  listRegistrationStats,
  listToppersByExam,
} from "@/lib/repo";
import { formatDateTime, formatINR, getExamStatusMeta } from "@/lib/format";
import { getConfiguredSiteUrl, SEO_CONFIG } from "@/lib/seo";
import { Navbar } from "@/components/Navbar";

async function LandingContent() {
  await connection();
  const [settings, allExams, regStats, totalStudents] = await Promise.all([
    getSettings(),
    listExams(),
    listRegistrationStats(),
    countStudents(),
  ]);

  const regCountByExam = new Map<string, number>();
  for (const r of regStats) {
    regCountByExam.set(r.examId, (regCountByExam.get(r.examId) ?? 0) + 1);
  }

  const visibleExams = allExams
    .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED")
    .sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime());

  const publishedExamIds = visibleExams.filter((e) => e.resultsPublished).map((e) => e.id);
  const toppersMap = await listToppersByExam(publishedExamIds);

  const exams = visibleExams.map((exam) => ({
    ...exam,
    regCount: regCountByExam.get(exam.id) ?? 0,
    topper: exam.resultsPublished ? toppersMap.get(exam.id) : undefined,
  }));

  const liveCount = exams.filter((e) => e.status === "LIVE").length;
  const publishedToppers = exams
    .filter((e) => e.topper)
    .map((e) => ({
      examTitle: e.title,
      prizeAmount: e.prizeAmount,
      topperName: e.topper!.studentName,
      topperCollege: e.topper!.college,
      score: e.topper!.score,
      totalMarks: e.topper!.totalMarks,
    }));

  const siteUrl = getConfiguredSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "EducationalOrganization",
        name: settings.siteName,
        description: SEO_CONFIG.description,
        ...(siteUrl ? { url: siteUrl } : {}),
        ...(settings.contactEmail || settings.contactPhone
          ? {
              contactPoint: {
                "@type": "ContactPoint",
                contactType: "customer support",
                ...(settings.contactEmail ? { email: settings.contactEmail } : {}),
                ...(settings.contactPhone ? { telephone: settings.contactPhone } : {}),
              },
            }
          : {}),
      },
      {
        "@type": "WebSite",
        name: settings.siteName,
        description: SEO_CONFIG.description,
        inLanguage: "en-IN",
        ...(siteUrl ? { url: siteUrl } : {}),
      },
    ],
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FC]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      {/* Announcement Strip */}
      {settings.announcement && (
        <div className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-4 py-2 text-center text-xs font-extrabold tracking-wide text-[#0B1221]">
          <span className="inline-flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 text-rose-600" />
            {settings.announcement}
          </span>
        </div>
      )}

      <Navbar siteName={settings.siteName} transparent />

      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-[#060B18] text-white">
        <div className="hero-grid-bg pointer-events-none absolute inset-0 opacity-80" />
        <div className="pointer-events-none absolute -top-32 left-1/4 h-[520px] w-[620px] rounded-full bg-[#2B4EFF]/30 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-[420px] w-[520px] rounded-full bg-amber-500/20 blur-[110px]" />
        <div className="pointer-events-none absolute top-1/2 left-0 h-[280px] w-[280px] rounded-full bg-cyan-500/15 blur-[90px]" />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-400/15 px-4 py-1.5 text-xs font-extrabold text-amber-300 shadow-sm">
                  <Trophy className="h-4 w-4" />
                  {formatINR(settings.topperPrizeAmount)} Cash Prize Every Exam
                </span>
                {liveCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    {liveCount} Exam Live Now
                  </span>
                )}
              </div>

              <h1 className="mt-6 text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-6xl">
                {settings.heroTitle}
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                {settings.heroSubtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#2B4EFF] to-[#4F46E5] px-7 py-4 text-sm font-extrabold text-white shadow-xl shadow-[#2B4EFF]/35 transition hover:-translate-y-0.5 hover:from-[#1E38CC] hover:to-[#4338CA]"
                >
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Register & Claim Your Seat
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#exams"
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-6 py-4 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  Explore Upcoming Exams
                </a>
              </div>

              <div className="mt-10 grid max-w-xl grid-cols-3 gap-4 border-t border-white/10 pt-7">
                <div>
                  <p className="text-2xl font-extrabold text-amber-400 sm:text-3xl">
                    {formatINR(settings.topperPrizeAmount)}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-400">Rank #1 Topper Prize</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-white sm:text-3xl">
                    {exams.length}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-400">Active Exams</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-emerald-400 sm:text-3xl">
                    100%
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-400">Zero-AI Fair Play</p>
                </div>
              </div>
            </div>

            {/* Right: Champion Trophy Card */}
            <div className="lg:col-span-5">
              <div className="relative rounded-3xl border border-amber-400/30 bg-gradient-to-b from-slate-800/90 via-slate-900/95 to-[#0B1221] p-7 shadow-2xl shadow-amber-500/10 backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    <Crown className="h-3.5 w-3.5" /> Grand Topper Reward
                  </span>
                  {totalStudents > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                      <Users className="h-3 w-3" /> {totalStudents} Joined
                    </span>
                  )}
                </div>

                <div className="mt-6 flex items-center gap-4">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-600 text-[#0B1221] shadow-lg shadow-amber-500/30">
                    <Trophy className="h-10 w-10" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Every Exam Champion Wins
                    </p>
                    <p className="bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-500 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-5xl">
                      {formatINR(settings.topperPrizeAmount)}
                    </p>
                  </div>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-slate-300">
                  {settings.prizeDescription}
                </p>

                <div className="mt-6 space-y-2.5 border-t border-white/10 pt-5 text-xs text-slate-200">
                  {[
                    "Open to all college students across India (any degree or year)",
                    "Instant rank card with accuracy, score & time breakdown",
                    "Every question's right answer & explanation stays saved forever",
                    "Strict fullscreen proctoring guarantees pure merit wins",
                  ].map((line) => (
                    <div key={line} className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{line}</span>
                    </div>
                  ))}
                </div>

                <Link
                  href="/signup"
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 py-3 text-sm font-extrabold text-[#0B1221] shadow-md transition hover:from-amber-300 hover:to-yellow-400"
                >
                  Compete for {formatINR(settings.topperPrizeAmount)} Now
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* UPCOMING EXAMS GRID */}
      <section id="exams" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              Limited Seats • Open Now
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-[#0B1221] sm:text-4xl">
              Upcoming Competitive Exams
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Pick your arena, test yourself against the sharpest college minds, and walk away with{" "}
              <strong className="text-[#0B1221]">{formatINR(settings.topperPrizeAmount)}</strong>{" "}
              plus a permanent verified rank card.
            </p>
          </div>
          <Link
            href="/signup"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#2B4EFF]"
          >
            Register Now <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-9 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {exams.length === 0 ? (
            <div className="col-span-full rounded-3xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              New exams are being scheduled right now. Check back shortly!
            </div>
          ) : (
            exams.map((exam) => {
              const meta = getExamStatusMeta(exam.status);
              return (
                <article
                  key={exam.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:border-[#2B4EFF]/50 hover:shadow-xl"
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-3.5">
                      <span className="rounded-md bg-white px-2.5 py-0.5 font-mono text-xs font-extrabold text-slate-700 ring-1 ring-slate-200">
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
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#2B4EFF]">
                        {exam.category}
                      </p>
                      <h3 className="mt-1.5 text-xl font-extrabold leading-snug text-[#0B1221]">
                        {exam.title}
                      </h3>
                      <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                        {exam.description}
                      </p>

                      {/* Highlighted Prize Strip */}
                      <div className="mt-5 flex items-center gap-3 rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 to-yellow-50 px-4 py-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
                          <Trophy className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-amber-950">
                            Topper Prize: {formatINR(exam.prizeAmount)}
                          </p>
                          <p className="truncate text-[11px] font-medium text-amber-800/80">
                            {exam.prizeDetails}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 grid grid-cols-2 gap-3 text-xs text-slate-600">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
                          <span className="font-semibold text-[#0B1221]">
                            {formatDateTime(exam.examDate)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
                          <span className="font-semibold text-[#0B1221]">
                            {exam.durationMinutes} Minutes
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <FileCheck2 className="h-4 w-4 shrink-0 text-slate-400" />
                          <span>
                            {exam.plannedQuestions && exam.plannedQuestions > 0
                              ? `${exam.plannedQuestions} MCQs${exam.plannedMarks && exam.plannedMarks > 0 ? ` • ${exam.plannedMarks} Marks` : ""}`
                              : exam.plannedMarks && exam.plannedMarks > 0
                                ? `${exam.plannedMarks} Marks`
                                : "Pattern TBA"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                          <span>
                            {exam.negativeMarks > 0
                              ? `−${exam.negativeMarks} Neg. Marks`
                              : "No Negative Marks"}
                          </span>
                        </div>
                      </div>

                      {exam.topper && (
                        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                          <strong>Champion:</strong> {exam.topper.studentName} ({exam.topper.score}/{exam.topper.totalMarks})
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-6 py-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Entry Fee
                      </p>
                      <p className="text-2xl font-extrabold text-[#0B1221]">
                        {exam.fee > 0 ? formatINR(exam.fee) : "FREE"}
                      </p>
                    </div>
                    <Link
                      href={`/signup?examId=${exam.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-5 py-3 text-xs font-extrabold text-white shadow-sm transition group-hover:bg-[#2B4EFF]"
                    >
                      Join Exam
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* PRIZES & WHY STUDENTS LOVE COMPETING */}
      <section id="prizes" className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
              Rewards & Edge
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-[#0B1221] sm:text-4xl">
              Why Ambitious Students Compete Here
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Built for real talent — win cash scholarships, benchmark your national rank, and
              review every answer key permanently.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Trophy,
                accent: "from-amber-400 to-yellow-500 text-[#0B1221]",
                title: `${formatINR(settings.topperPrizeAmount)} Cash Prize`,
                desc: "Every scheduled exam awards a direct scholarship cash prize to Rank #1.",
              },
              {
                icon: BarChart3,
                accent: "from-[#2B4EFF] to-indigo-600 text-white",
                title: "Live National Ranking",
                desc: "Know exactly where you stand across colleges with accuracy, score & speed stats.",
              },
              {
                icon: Target,
                accent: "from-emerald-500 to-teal-600 text-white",
                title: "Permanent Answer Keys",
                desc: "Review every question — your answer vs. the right answer & solution stays forever.",
              },
              {
                icon: GraduationCap,
                accent: "from-violet-500 to-purple-600 text-white",
                title: "Merit Recognition",
                desc: "Stand out on placements and resumes with verified competitive exam performance.",
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-3xl border border-slate-200 bg-[#F7F8FC] p-6 transition hover:border-[#2B4EFF]/40 hover:bg-white hover:shadow-md"
              >
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br shadow-sm ${card.accent}`}
                >
                  <card.icon className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-extrabold text-[#0B1221]">{card.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{card.desc}</p>
              </div>
            ))}
          </div>

          {/* Recognition Tiers */}
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <div className="flex items-center gap-4 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                <Crown className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
                  Rank #1 Champion
                </p>
                <p className="text-lg font-extrabold text-[#0B1221]">
                  {formatINR(settings.topperPrizeAmount)} Cash Prize
                </p>
                <p className="text-xs text-slate-600">Plus Official Topper Spotlight</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#2B4EFF] text-white">
                <Medal className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#2B4EFF]">
                  Top Merit Performers
                </p>
                <p className="text-lg font-extrabold text-[#0B1221]">Verified Rank Badge</p>
                <p className="text-xs text-slate-600">Permanent Leaderboard Recognition</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                  Every Participant
                </p>
                <p className="text-lg font-extrabold text-[#0B1221]">Lifetime Analytics</p>
                <p className="text-xs text-slate-600">Full Answer Review Always Saved</p>
              </div>
            </div>
          </div>

          {publishedToppers.length > 0 && (
            <div className="mt-8 rounded-3xl border border-amber-200 bg-amber-50/50 p-6">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
                Hall of Champions
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {publishedToppers.map((t, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-2xl border border-amber-200 bg-white px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-extrabold text-[#0B1221]">{t.topperName}</p>
                      <p className="text-[11px] text-slate-500">
                        {t.topperCollege} • {t.examTitle}
                      </p>
                    </div>
                    <span className="rounded-xl bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-800">
                      {t.score}/{t.totalMarks}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* STRICT ANTI-CHEAT SECTION */}
      <section id="rules" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl bg-[#0B1221] text-white shadow-2xl">
          <div className="grid gap-8 p-8 sm:p-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-rose-400/40 bg-rose-500/15 px-3.5 py-1 text-xs font-bold text-rose-300">
                <ShieldAlert className="h-3.5 w-3.5" />
                Zero-Tolerance Fair Exam Engine
              </div>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight">
                Pure Talent Wins — Zero AI or Google Cheating
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                To keep the {formatINR(settings.topperPrizeAmount)} prize 100% fair for honest
                students, our exam arena enforces fullscreen lock, tab-switch strikes, shortcut
                blocking, and server-synced timers.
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
                    <f.icon className="h-4 w-4 shrink-0 text-amber-400" />
                    {f.label}
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Official Exam Integrity Rules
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

      {/* FINAL HIGH-CONVERTING CTA */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#2B4EFF] via-indigo-600 to-[#0B1221] p-8 text-white shadow-xl sm:p-12">
          <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-amber-400/20 blur-3xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                <Sparkles className="h-3.5 w-3.5" /> Your Seat Is Waiting
              </p>
              <h3 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl">
                Ready to top the leaderboard and win {formatINR(settings.topperPrizeAmount)}?
              </h3>
              <p className="mt-2 text-sm text-indigo-100">
                Create your account in under 2 minutes, lock your exam slot, and prove your rank
                on a level playing field.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-extrabold text-[#0B1221] shadow-lg transition hover:bg-amber-300"
              >
                Register Now <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/status"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-white/20"
              >
                <Upload className="h-4 w-4" /> Re-upload Proof
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-2">
              <p className="text-sm font-extrabold text-[#0B1221]">{settings.siteName}</p>
              <p className="mt-1 max-w-md leading-relaxed text-slate-500">{settings.tagline}</p>
              {(settings.contactEmail || settings.contactPhone) && (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                  {settings.contactEmail && (
                    <a
                      href={`mailto:${settings.contactEmail}`}
                      className="font-semibold hover:text-[#2B4EFF] hover:underline"
                    >
                      {settings.contactEmail}
                    </a>
                  )}
                  {settings.contactPhone && (
                    <a
                      href={`tel:${settings.contactPhone.replace(/\s+/g, "")}`}
                      className="font-semibold hover:text-[#2B4EFF] hover:underline"
                    >
                      {settings.contactPhone}
                    </a>
                  )}
                </div>
              )}
            </div>

            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Platform
              </p>
              <ul className="mt-3 space-y-2">
                <li>
                  <Link href="/#exams" className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline">
                    Upcoming Exams
                  </Link>
                </li>
                <li>
                  <Link href="/practice" className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline">
                    Practice Mock
                  </Link>
                </li>
                <li>
                  <Link href="/status" className="font-semibold text-[#2B4EFF] hover:underline">
                    Track / Re-upload
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline">
                    Login
                  </Link>
                </li>
                <li>
                  <Link href="/signup" className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline">
                    Sign Up
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Company &amp; Policies
              </p>
              <ul className="mt-3 space-y-2">
                <li>
                  <Link href="/about" className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline">
                    Contact Us
                  </Link>
                </li>
                <li>
                  <Link href="/privacy-policy" className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline">
                    Terms &amp; Conditions
                  </Link>
                </li>
                <li>
                  <Link href="/refund-policy" className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline">
                    Refund Policy
                  </Link>
                </li>
                <li>
                  <Link href="/disclaimer" className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline">
                    Disclaimer
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 text-[11px] text-slate-400">
            <p>
              © {new Date().getFullYear()} {settings.siteName}. All rights reserved.
            </p>
            <p>Fair, merit-based online competitive examinations for college students.</p>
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
        <div className="min-h-screen bg-[#060B18] flex items-center justify-center text-white text-sm font-semibold">
          Loading Apex Scholar Arena...
        </div>
      }
    >
      <LandingContent />
    </Suspense>
  );
}
