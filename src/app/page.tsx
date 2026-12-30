import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  EyeOff,
  FileCheck2,
  Flame,
  GraduationCap,
  HelpCircle,
  Lock,
  MapPin,
  Medal,
  Megaphone,
  MessageSquare,
  MonitorUp,
  PenTool,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
  Users,
  Video,
  Zap,
} from "lucide-react";
import { getSupabaseAdmin } from "@/lib/supabase";
import { mapCourse } from "@/lib/live-classes";
import { DAY_SHORT_LABELS, formatTime12h } from "@/lib/live-class-format";
import { EXAM_TOPICS } from "@/lib/exam-topics";
import { INDIA_STATES_AND_UTS } from "@/lib/india-locations";
import type { Course, LiveClassStatus } from "@/lib/types";
import {
  getSettings,
  listExams,
  listSampleLeaderboards,
  listTopResultsByExam,
  listToppersByExam,
} from "@/lib/repo";
import { formatDateTime, formatINR, getExamStatusMeta } from "@/lib/format";
import { getConfiguredSiteUrl, SEO_CONFIG } from "@/lib/seo";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { ExamDetailsModal } from "@/components/ExamDetailsModal";
import { LeaderboardPreviewSection } from "@/components/LeaderboardPreviewSection";
import { CourseCountdownBanner } from "@/components/CourseCountdownBanner";
import { CourseSpotlightCarousel } from "@/components/CourseSpotlightCarousel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PROMO_FILTER_RE =
  /\b(prize|prizes|cash|win|winner|winners|reward|rewards|jackpot|lottery|pool|scholarship\s+cash)\b|₹\s*\d/i;

function sanitizeLandingText(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed || PROMO_FILTER_RE.test(trimmed)) return fallback;
  return trimmed;
}

async function fetchPublicCoursesForLanding(): Promise<Course[]> {
  try {
    const sb = getSupabaseAdmin();
    let cRes = await sb
      .from("courses")
      .select("id, code, title, subject, description, announcement, teacher_id, daily_auto_start_enabled, daily_start_time, duration_minutes, active_days, max_students, fee, banner_image_url, start_date, registration_start_date, registration_end_date, status, visible_to_students, created_at, updated_at")
      .or("visible_to_students.is.true,visible_to_students.is.null")
      .in("status", ["UPCOMING", "ACTIVE"])
      .order("start_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(24);

    if (cRes.error && /start_date/i.test(cRes.error.message ?? "")) {
      cRes = await sb
        .from("courses")
        .select("*")
        .or("visible_to_students.is.true,visible_to_students.is.null")
        .in("status", ["UPCOMING", "ACTIVE"])
        .order("created_at", { ascending: false })
        .limit(24);
    }

    if (cRes.error || !cRes.data || cRes.data.length === 0) {
      if (cRes.error) console.error("[landing] courses query error:", cRes.error.message);
      return [];
    }

    const rows = cRes.data as Record<string, unknown>[];
    const tIds = Array.from(
      new Set(rows.map((r) => (r.teacher_id ? String(r.teacher_id) : "")).filter(Boolean))
    );
    const cIds = rows.map((r) => String(r.id));

    // Fetch teacher profiles & live statuses in PARALLEL (cuts 1 full network RTT!)
    const [tRes, liveRes] = await Promise.all([
      tIds.length > 0
        ? sb
            .from("profiles")
            .select("id, name, subject_specialty, qualification")
            .in("id", tIds)
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      cIds.length > 0
        ? sb
            .from("live_classes")
            .select("id, course_id, status")
            .in("course_id", cIds)
            .eq("status", "LIVE")
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ]);

    const tMap = new Map<string, { name: string; subjectSpecialty?: string; qualification?: string }>();
    for (const t of (tRes.data ?? []) as Record<string, unknown>[]) {
      tMap.set(String(t.id), {
        name: String(t.name ?? "Faculty"),
        subjectSpecialty: t.subject_specialty ? String(t.subject_specialty) : undefined,
        qualification: t.qualification ? String(t.qualification) : undefined,
      });
    }

    const activeMap = new Map<string, { id: string; status: LiveClassStatus }>();
    for (const lr of (liveRes.data ?? []) as Record<string, unknown>[]) {
      if (lr.course_id) {
        activeMap.set(String(lr.course_id), { id: String(lr.id), status: "LIVE" });
      }
    }

    return rows
      .map((r) => mapCourse(r, tMap, undefined, activeMap))
      .sort((a, b) => {
        const aLive = a.activeLiveClassStatus === "LIVE" ? 0 : 1;
        const bLive = b.activeLiveClassStatus === "LIVE" ? 0 : 1;
        if (aLive !== bLive) return aLive - bLive;
        const aUp = a.status === "UPCOMING" ? 0 : 1;
        const bUp = b.status === "UPCOMING" ? 0 : 1;
        if (aUp !== bUp) return aUp - bUp;
        return 0;
      });
  } catch (err) {
    console.error("[landing] fetchPublicCourses failed:", err);
    return [];
  }
}

async function LandingContent() {
  await connection();
  // ALL top-level landing data fetched in ONE single parallel batch (no blocking auto-start writes!)
  const [settings, allExams, allSampleLeaderboards, publicCourses] = await Promise.all([
    getSettings(),
    listExams(),
    listSampleLeaderboards(),
    fetchPublicCoursesForLanding(),
  ]);

  const spotlightCourses = publicCourses.map((c) => ({
    id: c.id,
    courseTitle: sanitizeLandingText(c.title, c.title),
    courseCode: c.code,
    subject: c.subject,
    teacherName: c.teacherName,
    bannerImageUrl: c.bannerImageUrl,
    startDate: c.startDate,
    registrationStartDate: c.registrationStartDate,
    registrationEndDate: c.registrationEndDate,
    isLive: c.activeLiveClassStatus === "LIVE",
  }));

  const visibleExams = allExams
    .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED")
    .sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime());

  const publishedExamIds = visibleExams.filter((e) => e.resultsPublished).map((e) => e.id);
  const [toppersMap, topResultsMap] = await Promise.all([
    listToppersByExam(publishedExamIds),
    listTopResultsByExam(publishedExamIds, 5),
  ]);

  const exams = visibleExams.map((exam) => ({
    ...exam,
    topper: exam.resultsPublished ? toppersMap.get(exam.id) : undefined,
  }));

  const publishedWithRealIds = new Set(
    exams
      .filter((e) => e.resultsPublished && (topResultsMap.get(e.id)?.length ?? 0) > 0)
      .map((e) => e.id)
  );

  // Real published exams always take priority (never show any dummy rows for them)
  const officialLeaderboardExams = exams
    .filter((e) => publishedWithRealIds.has(e.id))
    .map((exam) => ({
      id: exam.id,
      code: exam.code,
      title: exam.title,
      category: exam.category,
      examDate: exam.examDate,
      plannedMarks: exam.plannedMarks,
      durationMinutes: exam.durationMinutes,
      resultsPublished: true,
      linkExamId: exam.id,
      realResults: topResultsMap.get(exam.id) ?? [],
    }));

  // Admin-configured sample rankings (auto-skipped if their linked exam has real published results)
  const customSampleLeaderboardExams = allSampleLeaderboards
    .filter((s) => s.visible && (!s.examId || !publishedWithRealIds.has(s.examId)))
    .filter((s) => s.entries.length > 0)
    .map((s) => ({
      id: `sample-${s.id}`,
      code: s.examCode,
      title: s.examTitle,
      category: s.examCategory,
      examDate: s.examDate,
      plannedMarks: s.totalMarks,
      durationMinutes: s.durationMinutes,
      resultsPublished: false,
      isCustomSample: true,
      linkExamId: s.examId ?? null,
      realResults: [],
      customSampleResults: s.entries,
    }));

  // Fallback illustrative preview only when admin has NOT configured any custom sample rankings yet
  const leaderboardExams =
    allSampleLeaderboards.length > 0
      ? [...officialLeaderboardExams, ...customSampleLeaderboardExams]
      : [
          ...officialLeaderboardExams,
          ...exams
            .filter((e) => !publishedWithRealIds.has(e.id))
            .map((exam) => ({
              id: exam.id,
              code: exam.code,
              title: exam.title,
              category: exam.category,
              examDate: exam.examDate,
              plannedMarks: exam.plannedMarks,
              durationMinutes: exam.durationMinutes,
              resultsPublished: false,
              linkExamId: exam.id,
              realResults: [],
            })),
        ];

  const liveCount = exams.filter((e) => e.status === "LIVE").length;
  const publishedToppers = exams
    .filter((e) => e.topper)
    .map((e) => ({
      examTitle: e.title,
      topperName: e.topper!.studentName,
      topperCollege: e.topper!.college,
      score: e.topper!.score,
      totalMarks: e.topper!.totalMarks,
    }));

  const announcementText = sanitizeLandingText(
    settings.announcement,
    "Registrations Open — Proctored Online Mock Tests, All-India Rankings, Full Solutions & Verified Merit Certificates!"
  );

  const safeHeroSubtitle = sanitizeLandingText(
    settings.heroSubtitle,
    "Prepare with real CBT-style timed exams built for college students and competitive aspirants. Experience distraction-free fullscreen testing, instant All-India rankings, detailed answer explanations, and verified merit certificates."
  );

  const hasCustomSafeHeadline =
    Boolean(settings.heroTitle?.trim()) && !PROMO_FILTER_RE.test(settings.heroTitle);

  const siteUrl = getConfiguredSiteUrl();
  const landingFaqs = [
    {
      q: "How does the free Daily 50-Question SSC CGL Challenge work?",
      a: "Every midnight (00:00 IST), 50 fresh SSC CGL-level questions covering Reasoning, Quantitative Aptitude, General Awareness, and Current Affairs rotate automatically. Students get a timed practice session, instant accuracy breakdown, solutions, and daily streak tracking.",
    },
    {
      q: "How do Live Online Classes work on mobile and laptop?",
      a: "Teachers can share their computer screen full-screen while keeping their live camera pinned in the corner. Students join from any mobile or laptop browser with privacy-first classmate name rosters, live polls, interactive whiteboard, numbered hand-raise queues, persistent session chat, recorded replays, and downloadable PDF notes.",
    },
    {
      q: "Are mock tests available in both English and Hindi?",
      a: "Yes. Supported competitive exams include a live EN / हिंदी bilingual toggle directly inside the timed CBT screen along with question palettes, review bookmarks, negative-marking calculations, and permanent answer keys.",
    },
    {
      q: "How are exam rankings and certificates kept fair?",
      a: "All competitive assessments run inside a strictly proctored fullscreen CBT interface with tab-switch strike monitoring, server-synced countdown timers, and copy/shortcut protection so every All-India rank and verified merit certificate stays credible.",
    },
    {
      q: "Which cities and states in India are supported?",
      a: "Apex Scholar Arena serves students across all 28 Indian states and 8 union territories — including Uttar Pradesh, Bihar, Delhi NCR, Rajasthan, Madhya Pradesh, Maharashtra, West Bengal, Tamil Nadu, Karnataka, and more — directly online with zero coaching commute.",
    },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "EducationalOrganization",
        name: settings.siteName,
        description: SEO_CONFIG.description,
        areaServed: {
          "@type": "Country",
          name: "India",
        },
        ...(siteUrl ? { url: siteUrl, logo: `${siteUrl}/apple-icon` } : {}),
        ...(settings.contactPhone
          ? {
              contactPoint: {
                "@type": "ContactPoint",
                contactType: "customer support",
                telephone: settings.contactPhone,
                availableLanguage: ["English", "Hindi"],
                ...(siteUrl ? { url: `${siteUrl}/contact` } : {}),
              },
            }
          : siteUrl
            ? {
                contactPoint: {
                  "@type": "ContactPoint",
                  contactType: "customer support",
                  availableLanguage: ["English", "Hindi"],
                  url: `${siteUrl}/contact`,
                },
              }
            : {}),
      },
      {
        "@type": "WebSite",
        name: settings.siteName,
        description: SEO_CONFIG.description,
        inLanguage: "en-IN",
        ...(siteUrl
          ? {
              url: siteUrl,
              potentialAction: {
                "@type": "SearchAction",
                target: `${siteUrl}/locations?q={search_term_string}`,
                "query-input": "required name=search_term_string",
              },
            }
          : {}),
      },
      {
        "@type": "FAQPage",
        mainEntity: landingFaqs.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
      ...publicCourses.slice(0, 6).map((course) => ({
        "@type": "Course",
        name: sanitizeLandingText(course.title, course.title),
        description: sanitizeLandingText(
          course.description ?? undefined,
          `Live interactive online batch for ${course.subject} on ${settings.siteName}.`
        ),
        courseCode: course.code,
        inLanguage: ["en", "hi"],
        provider: {
          "@type": "EducationalOrganization",
          name: settings.siteName,
          ...(siteUrl ? { url: siteUrl } : {}),
        },
        hasCourseInstance: {
          "@type": "CourseInstance",
          courseMode: "online",
          ...(course.startDate ? { startDate: course.startDate } : {}),
        },
      })),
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
      <div className="bg-gradient-to-r from-indigo-600 via-[#2B4EFF] to-indigo-600 px-4 py-2 text-center text-xs font-bold tracking-wide text-white">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          {announcementText}
        </span>
      </div>

      <Navbar siteName={settings.siteName} transparent />

      {/* TOP UPCOMING ONLINE COURSES AUTO-SCROLLING CAROUSEL */}
      {spotlightCourses.length > 0 && (
        <CourseSpotlightCarousel courses={spotlightCourses} intervalMs={5000} />
      )}

      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-[#060B18] text-white">
        <div className="hero-grid-bg pointer-events-none absolute inset-0 opacity-80" />
        <div className="pointer-events-none absolute -top-32 left-1/4 h-[520px] w-[620px] rounded-full bg-[#2B4EFF]/30 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-[420px] w-[520px] rounded-full bg-indigo-500/20 blur-[110px]" />
        <div className="pointer-events-none absolute top-1/2 left-0 h-[280px] w-[280px] rounded-full bg-cyan-500/15 blur-[90px]" />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-2 rounded-full border border-indigo-400/40 bg-indigo-500/15 px-4 py-1.5 text-xs font-bold text-indigo-200 shadow-sm">
                  <GraduationCap className="h-4 w-4 text-amber-300" />
                  Proctored Online Mock Tests &amp; Skill Assessments
                </span>
                {liveCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    {liveCount} Exam Live Now
                  </span>
                )}
              </div>

              <h1 className="mt-6 text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-6xl">
                {hasCustomSafeHeadline ? (
                  settings.heroTitle
                ) : (
                  <>
                    Practice Smarter. Measure Your Rank.{" "}
                    <span className="bg-gradient-to-r from-cyan-300 via-blue-300 to-indigo-300 bg-clip-text text-transparent">
                      Master Every Exam.
                    </span>
                  </>
                )}
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                {safeHeroSubtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#2B4EFF] to-[#4F46E5] px-7 py-4 text-sm font-extrabold text-white shadow-xl shadow-[#2B4EFF]/35 transition hover:-translate-y-0.5 hover:from-[#1E38CC] hover:to-[#4338CA]"
                >
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Create Free Account
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/daily-quiz"
                  className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-6 py-4 text-sm font-extrabold text-amber-200 transition hover:bg-amber-400/20"
                >
                  <Flame className="h-4 w-4 text-amber-300" />
                  Daily 50-Q Quiz
                </Link>
                <a
                  href={publicCourses.length > 0 ? "#courses" : "#exams"}
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-5 py-4 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  {publicCourses.length > 0 ? "Explore Live Courses" : "Explore Upcoming Exams"}
                </a>
              </div>

              {/* Generous, trustworthy educational status metrics */}
              <div className="mt-10 grid max-w-xl grid-cols-3 gap-4 border-t border-white/10 pt-7">
                <div>
                  <p className="text-2xl font-extrabold text-amber-300 sm:text-3xl">
                    Real CBT
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-400">Timed Exam Interface</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-white sm:text-3xl">
                    Instant
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-400">Rank &amp; Answer Keys</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-emerald-400 sm:text-3xl">
                    100%
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-400">Fair Proctored Testing</p>
                </div>
              </div>
            </div>

            {/* Right: Student Readiness Spotlight Card (100% Education-Focused) */}
            <div className="lg:col-span-5">
              <div className="relative rounded-3xl border border-indigo-400/30 bg-gradient-to-b from-slate-800/90 via-slate-900/95 to-[#0B1221] p-7 shadow-2xl shadow-indigo-500/10 backdrop-blur-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-indigo-200">
                    <BookOpenCheck className="h-3.5 w-3.5 text-amber-300" /> Real Exam Simulation
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    <ShieldCheck className="h-3 w-3" /> Verified Platform
                  </span>
                </div>

                <div className="mt-6 flex items-center gap-4">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B4EFF] via-indigo-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/30">
                    <Award className="h-10 w-10" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Built for Serious Aspirants
                    </p>
                    <p className="bg-gradient-to-r from-white via-blue-100 to-cyan-200 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent sm:text-4xl">
                      Track Your Growth
                    </p>
                  </div>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-slate-300">
                  Test your preparation under real examination conditions — measure speed, spot weak
                  topics, benchmark your rank against peers nationwide, and earn a verified merit
                  certificate.
                </p>

                <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                  {[
                    { title: "All-India", sub: "Live Ranking" },
                    { title: "Detailed", sub: "Solutions" },
                    { title: "Verified", sub: "Certificates" },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-2.5"
                    >
                      <p className="text-xs font-extrabold text-cyan-300">{item.title}</p>
                      <p className="mt-0.5 text-[10px] font-medium text-slate-400">{item.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-6 space-y-2.5 border-t border-white/10 pt-5 text-xs text-slate-200">
                  {[
                    "Open to college students & exam aspirants across India",
                    "Complete question-by-question answer keys & explanations",
                    "Accuracy, time-taken & negative-marking performance report",
                    "Distraction-free fullscreen mode for honest self-evaluation",
                  ].map((line) => (
                    <div key={line} className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span>{line}</span>
                    </div>
                  ))}
                </div>

                <Link
                  href="/practice"
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-extrabold text-[#0B1221] shadow-md transition hover:bg-indigo-50"
                >
                  Try Free Practice Mock
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* DAILY FREE 50-QUESTION SSC CGL CHALLENGE SPOTLIGHT */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-indigo-200 bg-gradient-to-r from-[#0B1221] via-[#132146] to-[#2B4EFF] p-6 text-white shadow-lg sm:p-8">
          <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-cyan-400/20 blur-3xl" />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  <Flame className="h-3.5 w-3.5" /> Free Daily Practice • Refreshes 00:00 IST
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200">
                  20,000+ Question Pool
                </span>
              </div>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Daily 50-Question SSC CGL &amp; Aptitude Challenge
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-200">
                Stay exam-sharp every single day with a fresh mix of Reasoning, General Awareness,
                Quantitative Aptitude, and Current Affairs — complete with instant accuracy reports,
                streak tracking, and full step-by-step explanations.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <Link
                href="/daily-quiz"
                className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-6 py-3.5 text-sm font-extrabold text-[#0B1221] shadow-md transition hover:bg-amber-300"
              >
                <Zap className="h-4 w-4" /> Start Today&apos;s Quiz
              </Link>
              <Link
                href="/practice"
                className="inline-flex items-center gap-1.5 rounded-2xl border border-white/25 bg-white/10 px-5 py-3.5 text-xs font-extrabold text-white transition hover:bg-white/20"
              >
                Sample Mock <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* UPCOMING ONLINE COURSES SECTION (Meta Ads Safe — zero currency/prize text) */}
      {publicCourses.length > 0 && (
        <section id="courses" className="mx-auto w-full max-w-7xl px-4 pt-16 pb-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-600">
                <Video className="h-3.5 w-3.5" />
                Live Interactive Batches ({publicCourses.length})
              </p>
              <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-[#0B1221] sm:text-4xl">
                Upcoming Online Live Courses
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-600">
                Join daily teacher-led live classes from your mobile or laptop with real-time doubt solving and structured preparation schedules.
              </p>
            </div>
            <Link
              href="/dashboard?tab=live-classes"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1E38CC]"
            >
              View All Courses <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-8 space-y-5">
            {publicCourses.map((course) => {
              const isLive = course.activeLiveClassStatus === "LIVE";
              const safeAnn = sanitizeLandingText(course.announcement ?? undefined, "");
              const fmtDate = (iso?: string | null) => {
                if (!iso) return "TBA";
                const d = new Date(iso);
                if (Number.isNaN(d.getTime())) return "TBA";
                return d.toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "Asia/Kolkata",
                });
              };
              return (
                <article
                  key={course.id}
                  className="group overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:border-[#2B4EFF]/50 hover:shadow-xl lg:flex lg:items-stretch"
                >
                  {/* Left: Full-frame Banner (zero cropped text on any screen size) */}
                  {course.bannerImageUrl && (
                    <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#0B1221] lg:aspect-auto lg:min-h-[250px] lg:w-[380px] xl:w-[440px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={course.bannerImageUrl}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-xl"
                      />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={course.bannerImageUrl}
                        alt={course.title}
                        loading="lazy"
                        decoding="async"
                        className="relative z-10 h-full w-full object-contain p-2 drop-shadow-md transition duration-300 group-hover:scale-[1.02]"
                      />
                    </div>
                  )}

                  {/* Right: Full-Row Structured Details + Aligned Action Bar */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="shrink-0 rounded-md bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#2B4EFF] ring-1 ring-indigo-200">
                            {course.code}
                          </span>
                          <span className="truncate text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
                            {course.subject}
                          </span>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100/90 px-3 py-1 text-[11px] font-extrabold text-amber-900 ring-1 ring-amber-200/80">
                          <Clock className="h-3.5 w-3.5" />
                          {course.dailyAutoStartEnabled
                            ? `Daily ${formatTime12h(course.dailyStartTime)} IST • ${course.durationMinutes}m`
                            : `${course.durationMinutes} min`}
                        </span>
                      </div>

                      <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between xl:gap-5">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-lg font-extrabold leading-snug tracking-tight text-[#0B1221] [text-wrap:balance] sm:text-xl">
                            {course.title}
                          </h3>
                          {course.teacherName && (
                            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-slate-600">
                              <GraduationCap className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
                              <span>
                                Faculty: <strong className="text-[#0B1221]">{course.teacherName}</strong>
                                {course.teacherQualification ? ` (${course.teacherQualification})` : ""}
                              </span>
                            </p>
                          )}
                        </div>

                        <div className="shrink-0 self-start xl:max-w-[300px]">
                          <CourseCountdownBanner
                            variant="card"
                            startDate={course.startDate}
                            registrationStartDate={course.registrationStartDate}
                            registrationEndDate={course.registrationEndDate}
                            isLive={isLive}
                          />
                        </div>
                      </div>

                      {course.description && (
                        <p className="line-clamp-2 text-sm leading-relaxed text-slate-600">
                          {course.description}
                        </p>
                      )}

                      {safeAnn && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/90 px-3.5 py-2.5">
                          <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <p className="min-w-0 flex-1 line-clamp-2 text-xs font-semibold leading-relaxed text-amber-900">
                            {safeAnn}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Bottom Aligned Bar: Key Dates + Schedule + CTA */}
                    <div className="flex flex-col gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="grid grid-cols-2 gap-x-5 gap-y-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-2">
                        <div>
                          <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                            Reg. Start
                          </p>
                          <p className="mt-0.5 text-xs font-extrabold text-[#0B1221]">
                            {fmtDate(course.registrationStartDate)}
                          </p>
                        </div>
                        <div className="sm:border-l sm:border-slate-200 sm:pl-6">
                          <p className="text-[10px] font-extrabold uppercase tracking-wide text-amber-700">
                            Reg. End
                          </p>
                          <p className="mt-0.5 text-xs font-extrabold text-[#0B1221]">
                            {fmtDate(course.registrationEndDate)}
                          </p>
                        </div>
                        <div className="sm:border-l sm:border-slate-200 sm:pl-6">
                          <p className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-700">
                            Course Starts
                          </p>
                          <p className="mt-0.5 text-xs font-extrabold text-[#0B1221]">
                            {fmtDate(course.startDate)}
                          </p>
                        </div>
                        {course.dailyAutoStartEnabled && course.activeDays.length > 0 && (
                          <div className="col-span-2 sm:col-span-1 sm:border-l sm:border-slate-200 sm:pl-6">
                            <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                              Class Days
                            </p>
                            <p className="mt-0.5 text-xs font-semibold text-slate-700">
                              {course.activeDays.map((d) => DAY_SHORT_LABELS[d]).join(", ")}
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                        <Link
                          href={`/courses/${encodeURIComponent(course.code.toLowerCase())}`}
                          className="inline-flex w-full items-center justify-center whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 sm:w-auto"
                        >
                          Details
                        </Link>
                        <Link
                          href="/dashboard?tab=live-classes"
                          className={`inline-flex w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-6 py-3 text-xs font-extrabold text-white shadow-sm transition sm:w-auto ${
                            isLive
                              ? "bg-red-600 hover:bg-red-700"
                              : "bg-[#2B4EFF] hover:bg-[#1E38CC]"
                          }`}
                        >
                          {isLive ? "Join Live Batch" : "Enroll in Dashboard"}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Live Classroom Experience Feature Strip */}
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: MonitorUp,
                title: "Screen Share + Teacher Cam",
                desc: "Full-screen teaching slide view with movable live faculty corner camera.",
              },
              {
                icon: Users,
                title: "Privacy-First Roster",
                desc: "Student cameras stay private from peers; active mics glow red clearly.",
              },
              {
                icon: PenTool,
                title: "Whiteboard & Live Polls",
                desc: "Real-time A/B/C/D quick polls, collaborative board & hand-raise queue.",
              },
              {
                icon: MessageSquare,
                title: "Saved Chat, Replays & Notes",
                desc: "Persistent class chat, bookmarked PDFs, replays & calendar reminders.",
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#2B4EFF]">
                  <feat.icon className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-extrabold text-[#0B1221]">{feat.title}</h3>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">{feat.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* UPCOMING EXAMS GRID */}
      <section id="exams" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              Registrations Open
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-[#0B1221] sm:text-4xl">
              Upcoming Proctored Exams &amp; Assessments
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Choose your subject test, practice in a real timed CBT interface, and unlock{" "}
              <strong className="text-[#0B1221]">
                instant ranking, full solutions &amp; a verified merit certificate
              </strong>
              .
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

                      {/* Educational Highlights Strip */}
                      <div className="mt-5 flex items-center gap-3 rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50 to-blue-50/70 px-4 py-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2B4EFF] text-white shadow-sm">
                          <Award className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#0B1221]">
                            Verified Merit Certificate
                          </p>
                          <p className="truncate text-[11px] font-medium text-slate-600">
                            All-India Rank • Detailed Answer Key &amp; Analytics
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

                      <ExamDetailsModal
                        exam={{
                          id: exam.id,
                          code: exam.code,
                          title: exam.title,
                          category: exam.category,
                          description: exam.description,
                          examDate: exam.examDate,
                          durationMinutes: exam.durationMinutes,
                          fee: exam.fee,
                          negativeMarks: exam.negativeMarks,
                          passingPercentage: exam.passingPercentage,
                          maxTabSwitches: exam.maxTabSwitches,
                          plannedQuestions: exam.plannedQuestions,
                          plannedMarks: exam.plannedMarks,
                          instructions: exam.instructions,
                        }}
                      />

                      {exam.topper && (
                        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                          <strong>Top Scorer:</strong> {exam.topper.studentName} ({exam.topper.score}/{exam.topper.totalMarks})
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-6 py-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Registration Fee
                      </p>
                      <p className="text-2xl font-extrabold text-[#0B1221]">
                        {exam.fee > 0 ? formatINR(exam.fee) : "FREE"}
                      </p>
                    </div>
                    <Link
                      href={`/signup?examId=${exam.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-5 py-3 text-xs font-extrabold text-white shadow-sm transition group-hover:bg-[#2B4EFF]"
                    >
                      Register
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* BENEFITS & LEARNING EDGE */}
      <section id="features" className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
              Student Benefits
            </p>
            <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-[#0B1221] sm:text-4xl">
              Why Serious Students Practice Here
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Built for real exam readiness — simulate real CBT pressure, benchmark your All-India
              rank, and review every answer key permanently.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: BookOpenCheck,
                accent: "from-[#2B4EFF] to-indigo-600 text-white",
                title: "Real CBT Experience",
                desc: "Authentic fullscreen exam interface with palette, review marks, calculator, and countdown timer.",
              },
              {
                icon: BarChart3,
                accent: "from-cyan-500 to-blue-600 text-white",
                title: "All-India Rank & Percentile",
                desc: "Measure where you stand across colleges with accuracy, score, and completion speed stats.",
              },
              {
                icon: Target,
                accent: "from-emerald-500 to-teal-600 text-white",
                title: "Permanent Answer Keys",
                desc: "Review every question — your response vs. the correct answer & explanation stays saved forever.",
              },
              {
                icon: GraduationCap,
                accent: "from-violet-500 to-purple-600 text-white",
                title: "Verified Certificates",
                desc: "Download printable merit and participation certificates to showcase your academic progress.",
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

          {/* Recognition Tiers (100% Merit & Certification focused) */}
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <div className="flex items-center gap-4 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-blue-50 p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#2B4EFF] text-white">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#2B4EFF]">
                  Top Scorers
                </p>
                <p className="text-lg font-extrabold text-[#0B1221]">Excellence Certificate</p>
                <p className="text-xs text-slate-600">Featured on Hall of Excellence</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
                <Medal className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-violet-700">
                  High Performers
                </p>
                <p className="text-lg font-extrabold text-[#0B1221]">Merit Rank Certificate</p>
                <p className="text-xs text-slate-600">Verified Leaderboard Standing</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Target className="h-6 w-6" />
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
            <div className="mt-8 rounded-3xl border border-indigo-200 bg-indigo-50/50 p-6">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
                Hall of Excellence — Top Scorers
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {publishedToppers.map((t, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-2xl border border-indigo-200 bg-white px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-extrabold text-[#0B1221]">{t.topperName}</p>
                      <p className="text-[11px] text-slate-500">
                        {t.topperCollege} • {t.examTitle}
                      </p>
                    </div>
                    <span className="rounded-xl bg-indigo-100 px-2.5 py-1 text-xs font-extrabold text-[#2B4EFF]">
                      {t.score}/{t.totalMarks}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* EXAM-WISE STUDENT LEADERBOARD PREVIEW */}
      <LeaderboardPreviewSection exams={leaderboardExams} />

      {/* ASSESSMENT JOURNEY (3 QUICK STEPS) */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
              Simple &amp; Transparent Process
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0B1221] sm:text-3xl">
              Your Exam Experience From Start to Rank Card
            </h2>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Pick Exam & Verify Seat",
                desc: "Complete your student profile once, select your preferred assessment, and confirm your seat directly inside your dashboard.",
                accent: "bg-indigo-50 text-[#2B4EFF] border-indigo-200",
              },
              {
                step: "02",
                title: "Attempt Timed CBT Exam",
                desc: "Take the assessment in fullscreen mode with live countdown, question palette, review bookmarks, and offline answer protection.",
                accent: "bg-cyan-50 text-cyan-700 border-cyan-200",
              },
              {
                step: "03",
                title: "Unlock Rank & Full Solutions",
                desc: "View your official rank, accuracy stats, question-by-question answer keys with explanations, and downloadable certificate.",
                accent: "bg-emerald-50 text-emerald-700 border-emerald-200",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200 bg-[#F7F8FC] p-5 transition hover:border-[#2B4EFF]/40 hover:bg-white hover:shadow-sm"
              >
                <span
                  className={`inline-flex rounded-xl border px-2.5 py-1 font-mono text-xs font-extrabold ${item.accent}`}
                >
                  {item.step}
                </span>
                <h3 className="mt-3 text-base font-extrabold text-[#0B1221]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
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
                Honest Evaluation — Zero AI or Search Cheating
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                To keep every rank, score, and merit certificate 100% credible for honest students,
                our exam arena enforces fullscreen lock, tab-switch strikes, shortcut blocking, and
                server-synced timers.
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

      {/* PAN-INDIA MOCK TEST & LIVE CLASSES SEO HUB */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#2B4EFF]">
                  <Target className="h-3.5 w-3.5" /> Subject-Wise Test Series
                </p>
                <h2 className="mt-1 text-xl font-extrabold text-[#0B1221]">
                  Popular Mock Test Hubs
                </h2>
              </div>
              <Link
                href="/mock-test"
                className="shrink-0 text-xs font-extrabold text-[#2B4EFF] hover:underline"
              >
                All Hubs →
              </Link>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {EXAM_TOPICS.slice(0, 10).map((topic) => (
                <Link
                  key={topic.slug}
                  href={`/mock-test/${encodeURIComponent(topic.slug)}`}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-[#2B4EFF]/50 hover:bg-indigo-50 hover:text-[#2B4EFF]"
                >
                  {topic.shortName} Mock Test
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                  <MapPin className="h-3.5 w-3.5" /> Pan-India Learning Network
                </p>
                <h2 className="mt-1 text-xl font-extrabold text-[#0B1221]">
                  Online Classes &amp; Tests Across India
                </h2>
              </div>
              <Link
                href="/locations"
                className="shrink-0 text-xs font-extrabold text-[#2B4EFF] hover:underline"
              >
                200+ Cities →
              </Link>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {INDIA_STATES_AND_UTS.slice(0, 12).map((st) => (
                <Link
                  key={st.slug}
                  href={`/online-classes/${encodeURIComponent(st.slug)}`}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                >
                  {st.name}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FREQUENTLY ASKED QUESTIONS (Matches FAQPage JSON-LD 1:1) */}
      <section id="faq" className="mx-auto w-full max-w-4xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
            <HelpCircle className="h-3.5 w-3.5" /> Quick Answers
          </p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0B1221] sm:text-3xl">
            Frequently Asked Questions
          </h2>
        </div>
        <div className="mt-7 space-y-3">
          {landingFaqs.map((item) => (
            <details
              key={item.q}
              className="group rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm open:border-[#2B4EFF]/40"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-extrabold text-[#0B1221]">
                <span>{item.q}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180 group-open:text-[#2B4EFF]" />
              </summary>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#2B4EFF] via-indigo-600 to-[#0B1221] p-8 text-white shadow-xl sm:p-12">
          <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-cyan-400/20 blur-3xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                <Sparkles className="h-3.5 w-3.5" /> Start Practicing Today
              </p>
              <h3 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl">
                Ready to benchmark your preparation and climb the leaderboard?
              </h3>
              <p className="mt-2 text-sm text-indigo-100">
                Create your account in under 2 minutes, pick an upcoming assessment, and track your
                progress with verified rankings and detailed solutions.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-extrabold text-[#0B1221] shadow-lg transition hover:bg-indigo-50"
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
      <SiteFooter
        siteName={settings.siteName}
        tagline={sanitizeLandingText(
          settings.tagline,
          "Merit-first, strictly proctored online mock exams and skill assessments for college students with transparent rankings, detailed solutions, and verified certificates."
        )}
        contactPhone={settings.contactPhone}
      />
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
