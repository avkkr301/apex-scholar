import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  Megaphone,
  PlayCircle,
  Radio,
  ShieldCheck,
  Video,
} from "lucide-react";
import { getSupabaseAdmin } from "@/lib/supabase";
import { mapCourse } from "@/lib/live-classes";
import { DAY_SHORT_LABELS, formatTime12h } from "@/lib/live-class-format";
import { buildPageMetadata, SEO_CONFIG } from "@/lib/seo";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { CourseCountdownBanner } from "@/components/CourseCountdownBanner";
import type { Course } from "@/lib/types";

const PROMO_FILTER_RE =
  /\b(prize|prizes|cash|win|winner|winners|reward|rewards|jackpot|lottery|pool|scholarship\s+cash)\b|₹\s*\d/i;

function sanitizeText(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  return PROMO_FILTER_RE.test(trimmed) ? "" : trimmed;
}

async function findPublicCourse(slug: string): Promise<Course | null> {
  const decoded = decodeURIComponent(slug).trim().toLowerCase();
  const sb = getSupabaseAdmin();
  const { data: rows } = await sb
    .from("courses")
    .select("*")
    .eq("visible_to_students", true);

  const match = (rows ?? []).find((r) => {
    const code = String(r.code ?? "").toLowerCase();
    const id = String(r.id ?? "").toLowerCase();
    return code === decoded || id === decoded;
  });
  if (!match) return null;

  const teacherMap = new Map<
    string,
    { name: string; subjectSpecialty?: string; qualification?: string }
  >();
  if (match.teacher_id) {
    const { data: tRow } = await sb
      .from("profiles")
      .select("id, name, subject_specialty, qualification")
      .eq("id", match.teacher_id)
      .maybeSingle();
    if (tRow) {
      teacherMap.set(String(tRow.id), {
        name: String(tRow.name ?? "Faculty"),
        subjectSpecialty: tRow.subject_specialty ? String(tRow.subject_specialty) : undefined,
        qualification: tRow.qualification ? String(tRow.qualification) : undefined,
      });
    }
  }
  return mapCourse(match as Record<string, unknown>, teacherMap);
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "TBA";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "TBA";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const course = await findPublicCourse(slug);
    if (!course) {
      return buildPageMetadata({
        title: "Course Not Found",
        description: "The requested live course could not be found.",
        noIndex: true,
      });
    }
    return buildPageMetadata({
      title: `${course.title} (${course.code}) — Live Online Course`,
      description:
        sanitizeText(course.description) ||
        `Join daily teacher-led live classes in ${course.subject} with Apex Scholar Arena.`,
      path: `/courses/${encodeURIComponent(course.code.toLowerCase())}`,
    });
  } catch {
    return buildPageMetadata({
      title: "Live Online Courses",
      description: SEO_CONFIG.description,
      path: "/#courses",
    });
  }
}

async function CourseDetailContent({ slug }: { slug: string }) {
  await connection();
  const course = await findPublicCourse(slug);
  if (!course) notFound();

  const safeAnn = sanitizeText(course.announcement);
  const safeDesc = sanitizeText(course.description);

  // Load any Free Demo Preview videos/notes marked by teacher/admin
  let freePreviews: Array<{ id: string; kind: string; title: string; url: string; notes: string | null }> = [];
  try {
    const sb = getSupabaseAdmin();
    const { data: prevRows } = await sb
      .from("course_resources")
      .select("id, kind, title, url, notes")
      .eq("course_id", course.id)
      .eq("is_free_preview", true)
      .order("created_at", { ascending: false })
      .limit(6);
    freePreviews = (prevRows ?? []).map((r) => ({
      id: String(r.id),
      kind: String(r.kind ?? "REPLAY"),
      title: String(r.title ?? "Free Demo"),
      url: String(r.url ?? ""),
      notes: r.notes ? String(r.notes) : null,
    }));
  } catch {
    freePreviews = [];
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/#courses"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2B4EFF] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to All Courses
      </Link>

      <article className="mt-5 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        {course.bannerImageUrl && (
          <div className="relative aspect-[16/9] max-h-[380px] w-full overflow-hidden bg-[#0B1221]">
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
              className="relative z-10 h-full w-full object-contain p-3 drop-shadow-lg"
            />
          </div>
        )}

        <div className="space-y-5 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-indigo-50 px-2.5 py-1 font-mono text-xs font-extrabold text-[#2B4EFF] ring-1 ring-indigo-200">
                {course.code}
              </span>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#2B4EFF]">
                {course.subject}
              </span>
            </div>
            <CourseCountdownBanner
              variant="card"
              startDate={course.startDate}
              registrationStartDate={course.registrationStartDate}
              registrationEndDate={course.registrationEndDate}
              isLive={course.activeLiveClassStatus === "LIVE"}
            />
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0B1221] sm:text-3xl">
              {course.title}
            </h1>
            {course.teacherName && (
              <p className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-slate-600">
                <GraduationCap className="h-4 w-4 text-[#2B4EFF]" />
                Faculty: <strong className="text-[#0B1221]">{course.teacherName}</strong>
                {course.teacherQualification ? ` (${course.teacherQualification})` : ""}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
            <div>
              <p className="text-[10px] font-extrabold uppercase text-slate-500">Reg. Start</p>
              <p className="mt-1 flex items-center gap-1 text-xs font-extrabold text-[#0B1221]">
                <Calendar className="h-3.5 w-3.5 text-cyan-600" />
                {fmtDate(course.registrationStartDate)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase text-amber-700">Reg. End</p>
              <p className="mt-1 flex items-center gap-1 text-xs font-extrabold text-[#0B1221]">
                <Clock className="h-3.5 w-3.5 text-amber-600" />
                {fmtDate(course.registrationEndDate)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase text-emerald-700">Course Starts</p>
              <p className="mt-1 flex items-center gap-1 text-xs font-extrabold text-[#0B1221]">
                <Radio className="h-3.5 w-3.5 text-emerald-600" />
                {fmtDate(course.startDate)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase text-slate-500">Schedule</p>
              <p className="mt-1 flex items-center gap-1 text-xs font-extrabold text-[#0B1221]">
                <Video className="h-3.5 w-3.5 text-[#2B4EFF]" />
                {course.dailyAutoStartEnabled
                  ? `Daily ${formatTime12h(course.dailyStartTime)}`
                  : `${course.durationMinutes} min`}
              </p>
            </div>
          </div>

          {safeDesc && (
            <div>
              <h2 className="text-sm font-extrabold text-[#0B1221]">About This Course</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {safeDesc}
              </p>
            </div>
          )}

          {safeAnn && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p className="whitespace-pre-line text-xs font-semibold leading-relaxed text-amber-900">
                {safeAnn}
              </p>
            </div>
          )}

          {freePreviews.length > 0 && (
            <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-emerald-900">
                Free Demo Previews (Try Before Enrolling)
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {freePreviews.map((fp) => (
                  <a
                    key={fp.id}
                    href={fp.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-xs font-bold text-[#0B1221] shadow-sm transition hover:border-emerald-400"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {fp.kind === "NOTES" ? (
                        <FileText className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
                      ) : (
                        <PlayCircle className="h-4 w-4 shrink-0 text-red-600" />
                      )}
                      <span className="truncate">{fp.title}</span>
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 text-xs text-slate-700 sm:grid-cols-3">
            <p className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
              Live interactive teacher-led sessions
            </p>
            <p className="flex items-center gap-2 font-semibold">
              <Video className="h-4 w-4 shrink-0 text-emerald-600" />
              Mobile &amp; laptop ready classroom
            </p>
            <p className="flex items-center gap-2 font-semibold">
              <Clock className="h-4 w-4 shrink-0 text-amber-600" />
              {course.activeDays.map((d) => DAY_SHORT_LABELS[d]).join(", ")} • {course.durationMinutes}m
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <Link
              href="/live/check"
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Test Camera &amp; Mic
            </Link>
            <Link
              href="/dashboard?tab=live-classes"
              className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-6 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#1E38CC]"
            >
              Enroll in Student Dashboard <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </article>
    </main>
  );
}

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      <Navbar />
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-16 text-center text-sm text-slate-500">
            Loading course details...
          </div>
        }
      >
        <CourseDetailContent slug={slug} />
      </Suspense>
      <SiteFooter />
    </div>
  );
}
