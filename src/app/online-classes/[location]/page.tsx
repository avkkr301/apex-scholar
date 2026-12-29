import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowRight,
  BookOpenCheck,
  Camera,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  Radio,
  ShieldCheck,
  Video,
} from "lucide-react";
import { getSupabaseAdmin } from "@/lib/supabase";
import { mapCourse } from "@/lib/live-classes";
import { DAY_SHORT_LABELS, formatTime12h } from "@/lib/live-class-format";
import {
  getCitiesForState,
  getLocationBySlug,
  getNearbyLocations,
} from "@/lib/india-locations";
import { buildPageMetadata, getConfiguredSiteUrl } from "@/lib/seo";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import type { Course } from "@/lib/types";

const PROMO_FILTER_RE =
  /\b(prize|prizes|cash|win|winner|winners|reward|rewards|jackpot|lottery|pool|scholarship\s+cash)\b|₹\s*\d/i;

function sanitizeText(raw?: string | null): string {
  if (!raw) return "";
  const t = raw.trim();
  return PROMO_FILTER_RE.test(t) ? "" : t;
}

async function fetchPublicCourses(): Promise<Course[]> {
  try {
    const sb = getSupabaseAdmin();
    const { data: rows } = await sb
      .from("courses")
      .select("*")
      .eq("visible_to_students", true)
      .order("created_at", { ascending: false })
      .limit(12);
    if (!rows || rows.length === 0) return [];

    const teacherIds = Array.from(
      new Set(rows.map((r) => (r.teacher_id ? String(r.teacher_id) : "")).filter(Boolean))
    );
    const teacherMap = new Map<
      string,
      { name: string; subjectSpecialty?: string; qualification?: string }
    >();
    if (teacherIds.length > 0) {
      const { data: tRows } = await sb
        .from("profiles")
        .select("id, name, subject_specialty, qualification")
        .in("id", teacherIds);
      for (const t of tRows ?? []) {
        teacherMap.set(String(t.id), {
          name: String(t.name ?? "Faculty"),
          subjectSpecialty: t.subject_specialty ? String(t.subject_specialty) : undefined,
          qualification: t.qualification ? String(t.qualification) : undefined,
        });
      }
    }
    return rows.map((r) => mapCourse(r as Record<string, unknown>, teacherMap));
  } catch {
    return [];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ location: string }>;
}): Promise<Metadata> {
  const { location } = await params;
  const loc = getLocationBySlug(location);
  if (!loc) {
    return buildPageMetadata({
      title: "Online Classes Not Found",
      description: "Browse live online classes across every state and city in India.",
      noIndex: true,
    });
  }

  const placeLabel = loc.type === "city" ? `${loc.name}, ${loc.stateName}` : `${loc.name}, India`;
  return buildPageMetadata({
    title: `Live Online Classes & Courses in ${loc.name} (${loc.type === "city" ? loc.stateName : "India"})`,
    description: `Join daily teacher-led live online classes in ${placeLabel}. Interactive mobile & laptop classroom with doubt solving, recorded replays, PDF notes, and mock test series for ${loc.popularExams.slice(0, 4).join(", ")}.`,
    path: `/online-classes/${encodeURIComponent(loc.slug)}`,
  });
}

async function OnlineClassesLocationContent({ location }: { location: string }) {
  await connection();
  const loc = getLocationBySlug(location);
  if (!loc) notFound();

  const courses = await fetchPublicCourses();
  const relatedCities = getNearbyLocations(loc, 12);
  const stateCities = loc.type === "state" ? getCitiesForState(loc.stateSlug) : [];
  const baseUrl = getConfiguredSiteUrl();
  const canonicalUrl = `${baseUrl}/online-classes/${encodeURIComponent(loc.slug)}`;

  const faqs = [
    {
      q: `Can students from ${loc.name} join Apex Scholar live online classes on mobile?`,
      a: `Yes. Students in ${loc.name}${loc.type === "city" ? `, ${loc.stateName}` : ""} can join live teacher-led classes directly from any Android/iOS smartphone or laptop browser — complete with Audio-Only Data Saver mode for 4G/5G networks.`,
    },
    {
      q: `Which exams and skills are covered in online classes for ${loc.name} students?`,
      a: `Our live batches and study programs support learners preparing for ${loc.popularExams.join(", ")} with structured schedules, interactive whiteboards, and daily doubt solving.`,
    },
    {
      q: `What if I miss a live class from ${loc.name}?`,
      a: `Every enrolled batch includes recorded replay links and daily PDF study notes right inside the Student Dashboard so you never fall behind.`,
    },
    {
      q: `Do you also provide online test series in ${loc.name}?`,
      a: `Yes! Combine live classes with our strictly proctored online mock tests and free Daily 50-Question SSC CGL practice quiz benchmarked across all of India.`,
    },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: baseUrl },
          { "@type": "ListItem", position: 2, name: "India Locations", item: `${baseUrl}/locations` },
          ...(loc.type === "city"
            ? [
                {
                  "@type": "ListItem",
                  position: 3,
                  name: `Online Classes in ${loc.stateName}`,
                  item: `${baseUrl}/online-classes/${loc.stateSlug}`,
                },
                { "@type": "ListItem", position: 4, name: loc.name, item: canonicalUrl },
              ]
            : [{ "@type": "ListItem", position: 3, name: loc.name, item: canonicalUrl }]),
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
      ...(courses.length > 0
        ? [
            {
              "@type": "ItemList",
              name: `Online Live Courses for ${loc.name} Students`,
              itemListElement: courses.slice(0, 6).map((c, idx) => ({
                "@type": "ListItem",
                position: idx + 1,
                name: c.title,
                url: `${baseUrl}/courses/${encodeURIComponent(c.code.toLowerCase())}`,
              })),
            },
          ]
        : []),
    ],
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
        <Link href="/" className="hover:text-[#2B4EFF]">Home</Link>
        <span>/</span>
        <Link href="/locations" className="hover:text-[#2B4EFF]">All India Locations</Link>
        {loc.type === "city" && (
          <>
            <span>/</span>
            <Link href={`/online-classes/${loc.stateSlug}`} className="hover:text-[#2B4EFF]">
              {loc.stateName}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-[#0B1221]">{loc.name}</span>
      </nav>

      {/* Hero */}
      <section className="mt-5 rounded-3xl bg-gradient-to-br from-[#060B18] via-[#13214A] to-[#2B4EFF] p-6 text-white shadow-xl sm:p-10">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0B1221]">
          <MapPin className="h-3.5 w-3.5" />
          {loc.type === "city" ? `${loc.name}, ${loc.stateName}` : `${loc.name} • ${loc.region}`}
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
          Best Live Online Classes &amp; Courses in {loc.name}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-indigo-100 sm:text-base">
          {loc.focusNote} Join interactive teacher-led batches from your mobile or laptop — with
          real-time doubt solving, live collaborative whiteboard, recorded replays, and daily PDF notes.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/dashboard?tab=live-classes"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-xs font-extrabold text-[#0B1221] shadow-md transition hover:bg-amber-300"
          >
            <Video className="h-4 w-4" /> Explore Live Batches <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href={`/online-test-series/${loc.slug}`}
            className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-xs font-extrabold text-white transition hover:bg-white/20"
          >
            <BookOpenCheck className="h-4 w-4" /> Online Test Series in {loc.name}
          </Link>
          <Link
            href="/live/check"
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-xs font-bold text-indigo-100 hover:bg-white/15"
          >
            <Camera className="h-4 w-4" /> Test Cam &amp; Mic
          </Link>
        </div>
      </section>

      {/* Highlights for this Location */}
      <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Radio, title: "Daily Live Batches", text: `Join structured IST live classes right from ${loc.name}.` },
          { icon: ShieldCheck, title: loc.languages, text: "Clear explanations designed for Indian college students." },
          { icon: Video, title: "Mobile & Laptop Ready", text: "Includes Audio-Only Data Saver mode for 4G/5G." },
          { icon: GraduationCap, title: "Replays & PDF Notes", text: "Catch up anytime with recorded sessions & homework PDFs." },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <Icon className="h-5 w-5 text-[#2B4EFF]" />
              <h2 className="mt-3 text-sm font-extrabold text-[#0B1221]">{item.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.text}</p>
            </div>
          );
        })}
      </section>

      {/* Regional Focus Exams & Skills */}
      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-extrabold text-[#0B1221]">
          Popular Exams &amp; Online Courses Prepared in {loc.name}
        </h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {loc.popularExams.map((exam) => (
            <span
              key={exam}
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-bold text-[#2B4EFF]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> {exam}
            </span>
          ))}
        </div>
      </section>

      {/* Live Courses Currently Open */}
      {courses.length > 0 && (
        <section className="mt-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-extrabold text-[#0B1221]">
              Upcoming &amp; Active Live Courses Open in {loc.name}
            </h2>
            <Link
              href="/dashboard?tab=live-classes"
              className="text-xs font-extrabold text-[#2B4EFF] hover:underline"
            >
              Enroll in Dashboard →
            </Link>
          </div>

          <div className="space-y-4">
            {courses.map((course) => {
              const safeDesc = sanitizeText(course.description);
              return (
                <article
                  key={course.id}
                  className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:flex lg:items-stretch"
                >
                  {course.bannerImageUrl && (
                    <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#0B1221] lg:aspect-auto lg:min-h-[210px] lg:w-[320px]">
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
                        className="relative z-10 h-full w-full object-contain p-2"
                      />
                    </div>
                  )}
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-5 sm:p-6">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#2B4EFF]">
                          {course.code}
                        </span>
                        <span className="text-xs font-extrabold uppercase text-[#2B4EFF]">
                          {course.subject}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                          <Clock className="h-3 w-3" />
                          {course.dailyAutoStartEnabled
                            ? `Daily ${formatTime12h(course.dailyStartTime)} IST`
                            : `${course.durationMinutes} min`}
                        </span>
                      </div>
                      <h3 className="mt-2 text-lg font-extrabold text-[#0B1221]">
                        {course.title}
                      </h3>
                      {course.teacherName && (
                        <p className="mt-1 text-xs font-semibold text-slate-600">
                          Faculty: <strong className="text-[#0B1221]">{course.teacherName}</strong>
                        </p>
                      )}
                      {safeDesc && (
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                          {safeDesc}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {course.activeDays.map((d) => DAY_SHORT_LABELS[d]).join(", ")} • {course.durationMinutes} min
                      </span>
                      <div className="flex gap-2">
                        <Link
                          href={`/courses/${encodeURIComponent(course.code.toLowerCase())}`}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          Course Details
                        </Link>
                        <Link
                          href="/dashboard?tab=live-classes"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
                        >
                          Enroll Now <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* FAQ Section */}
      <section className="mt-10 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-extrabold text-[#0B1221]">
          Frequently Asked Questions — Online Classes in {loc.name}
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {faqs.map((f) => (
            <div key={f.q} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <h3 className="text-sm font-extrabold text-[#0B1221]">{f.q}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Internal Links to Cities / State */}
      {(stateCities.length > 0 || relatedCities.length > 0) && (
        <section className="mt-10 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-[#0B1221]">
            {loc.type === "state"
              ? `Online Live Classes by City in ${loc.name}`
              : `Online Classes in Nearby Cities (${loc.stateName} & ${loc.region})`}
          </h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {(loc.type === "state" ? stateCities : relatedCities).map((item) => (
              <Link
                key={item.slug}
                href={`/online-classes/${item.slug}`}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#2B4EFF] hover:bg-indigo-50 hover:text-[#2B4EFF]"
              >
                Online Classes in {item.name}
              </Link>
            ))}
            <Link
              href="/locations"
              className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-extrabold text-[#2B4EFF]"
            >
              View All India States &amp; Cities →
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}

export default async function OnlineClassesLocationPage({
  params,
}: {
  params: Promise<{ location: string }>;
}) {
  const { location } = await params;
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      <Navbar />
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 text-center text-sm text-slate-500">
            Loading online classes...
          </div>
        }
      >
        <OnlineClassesLocationContent location={location} />
      </Suspense>
      <SiteFooter />
    </div>
  );
}
