import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  MapPin,
  ShieldCheck,
  Video,
} from "lucide-react";
import { listExams } from "@/lib/repo";
import { formatDateTime, getExamStatusMeta } from "@/lib/format";
import {
  getCitiesForState,
  getLocationBySlug,
  getNearbyLocations,
} from "@/lib/india-locations";
import { buildPageMetadata, getConfiguredSiteUrl } from "@/lib/seo";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ location: string }>;
}): Promise<Metadata> {
  const { location } = await params;
  const loc = getLocationBySlug(location);
  if (!loc) {
    return buildPageMetadata({
      title: "Online Test Series Not Found",
      description: "Browse proctored online mock tests and test series across India.",
      noIndex: true,
    });
  }

  const placeLabel = loc.type === "city" ? `${loc.name}, ${loc.stateName}` : `${loc.name}, India`;
  return buildPageMetadata({
    title: `Online Test Series & Proctored Mock Exams in ${loc.name} (${loc.type === "city" ? loc.stateName : "India"})`,
    description: `Attempt timed CBT online test series in ${placeLabel} with All-India rank analytics, bilingual Hindi/English questions, detailed answer keys, and verified merit certificates for ${loc.popularExams.slice(0, 4).join(", ")}.`,
    path: `/online-test-series/${encodeURIComponent(loc.slug)}`,
  });
}

async function OnlineTestSeriesLocationContent({ location }: { location: string }) {
  await connection();
  const loc = getLocationBySlug(location);
  if (!loc) notFound();

  const allExams = await listExams().catch(() => []);
  const activeExams = allExams
    .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED")
    .slice(0, 9);

  const relatedCities = getNearbyLocations(loc, 12);
  const stateCities = loc.type === "state" ? getCitiesForState(loc.stateSlug) : [];
  const baseUrl = getConfiguredSiteUrl();
  const canonicalUrl = `${baseUrl}/online-test-series/${encodeURIComponent(loc.slug)}`;

  const faqs = [
    {
      q: `How can students in ${loc.name} attempt online mock tests on Apex Scholar Arena?`,
      a: `Create a free student account, pick any upcoming CBT mock exam or open our free Daily 50-Question SSC CGL Quiz, and attempt right from your laptop or smartphone browser with instant rank analytics.`,
    },
    {
      q: `Are online test series available in Hindi & English for ${loc.name} students?`,
      a: `Yes! Selected exams and our daily practice quizzes include a live EN | हिंदी toggle so ${loc.name} students can read questions and explanations comfortably in either language.`,
    },
    {
      q: `Which competitive exams are covered for ${loc.name}?`,
      a: `Students in ${loc.name}${loc.type === "city" ? `, ${loc.stateName}` : ""} practice for ${loc.popularExams.join(", ")} alongside national-level Aptitude, Reasoning, GK, and General Studies assessments.`,
    },
    {
      q: `Do I get a certificate and full answer key after the test?`,
      a: `Yes. Every published exam includes question-by-question solutions, negative-marking score breakdowns, All-India rank percentile, and a printable verified merit certificate.`,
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
                  name: `Online Test Series in ${loc.stateName}`,
                  item: `${baseUrl}/online-test-series/${loc.stateSlug}`,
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
      ...(activeExams.length > 0
        ? [
            {
              "@type": "ItemList",
              name: `Online Mock Exams & Test Series in ${loc.name}`,
              itemListElement: activeExams.map((e, idx) => ({
                "@type": "ListItem",
                position: idx + 1,
                name: e.title,
                url: `${baseUrl}/exams/${encodeURIComponent(e.code.toLowerCase())}`,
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
            <Link href={`/online-test-series/${loc.stateSlug}`} className="hover:text-[#2B4EFF]">
              {loc.stateName}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-[#0B1221]">{loc.name}</span>
      </nav>

      {/* Hero */}
      <section className="mt-5 rounded-3xl bg-gradient-to-br from-[#060B18] via-[#0F1D44] to-[#2B4EFF] p-6 text-white shadow-xl sm:p-10">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0B1221]">
          <MapPin className="h-3.5 w-3.5" />
          {loc.type === "city" ? `${loc.name}, ${loc.stateName}` : `${loc.name} • ${loc.region}`}
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
          Online Test Series &amp; Proctored Mock Exams in {loc.name}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-indigo-100 sm:text-base">
          {loc.focusNote} Benchmark your speed and accuracy against students nationwide with
          real CBT exam timers, strict anti-cheat proctoring, full solutions, and verified certificates.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/exams"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-xs font-extrabold text-[#0B1221] shadow-md transition hover:bg-amber-300"
          >
            <BookOpenCheck className="h-4 w-4" /> Browse All Test Series <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/daily-quiz"
            className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-xs font-extrabold text-white transition hover:bg-white/20"
          >
            <Flame className="h-4 w-4 text-amber-300" /> Free Daily 50-Q SSC Quiz
          </Link>
          <Link
            href={`/online-classes/${loc.slug}`}
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-xs font-bold text-indigo-100 hover:bg-white/15"
          >
            <Video className="h-4 w-4" /> Live Classes in {loc.name}
          </Link>
        </div>
      </section>

      {/* Feature Strip */}
      <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: ShieldCheck, title: "Anti-Cheat Proctored", text: "Fullscreen timed CBT interface for fair merit rankings." },
          { icon: BarChart3, title: "All-India Rank Card", text: "Track accuracy, percentile & speed across every attempt." },
          { icon: Flame, title: "Daily 50-Q Practice", text: "Fresh Reasoning, GK, GS & Current Affairs every 24 hours." },
          { icon: Award, title: "Verified Certificate", text: "Printable merit certificates & question-wise solutions." },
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

      {/* Exams Covered */}
      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-extrabold text-[#0B1221]">
          Competitive Exams &amp; Subjects Supported in {loc.name}
        </h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {loc.popularExams.map((exam) => (
            <span
              key={exam}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> {exam}
            </span>
          ))}
        </div>
      </section>

      {/* Active Online Exams Grid */}
      {activeExams.length > 0 && (
        <section className="mt-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-extrabold text-[#0B1221]">
              Live &amp; Upcoming Online Mock Exams for {loc.name} Students
            </h2>
            <Link href="/exams" className="text-xs font-extrabold text-[#2B4EFF] hover:underline">
              View All Exams →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {activeExams.map((exam) => {
              const meta = getExamStatusMeta(exam.status);
              return (
                <article
                  key={exam.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-[#2B4EFF]/50 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#2B4EFF]">
                        {exam.code}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${meta.bg} ${meta.text} ${meta.border}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-extrabold text-[#0B1221]">{exam.title}</h3>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#2B4EFF]" />
                        {formatDateTime(exam.examDate)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-amber-600" />
                        {exam.durationMinutes} min
                      </span>
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                    <Link
                      href={`/exams/${encodeURIComponent(exam.code.toLowerCase())}`}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Syllabus
                    </Link>
                    <Link
                      href={`/signup?examId=${encodeURIComponent(exam.id)}`}
                      className="flex-1 rounded-xl bg-[#2B4EFF] px-3 py-2 text-center text-xs font-extrabold text-white hover:bg-[#1E38CC]"
                    >
                      Register
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* FAQ */}
      <section className="mt-10 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-extrabold text-[#0B1221]">
          Frequently Asked Questions — Online Test Series in {loc.name}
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

      {/* Internal Links */}
      {(stateCities.length > 0 || relatedCities.length > 0) && (
        <section className="mt-10 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-[#0B1221]">
            {loc.type === "state"
              ? `Online Test Series by City in ${loc.name}`
              : `Online Test Series in Nearby Cities (${loc.stateName} & ${loc.region})`}
          </h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {(loc.type === "state" ? stateCities : relatedCities).map((item) => (
              <Link
                key={item.slug}
                href={`/online-test-series/${item.slug}`}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#2B4EFF] hover:bg-indigo-50 hover:text-[#2B4EFF]"
              >
                Test Series in {item.name}
              </Link>
            ))}
            <Link
              href="/locations"
              className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-extrabold text-[#2B4EFF]"
            >
              Browse All India Locations →
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}

export default async function OnlineTestSeriesLocationPage({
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
            Loading online test series...
          </div>
        }
      >
        <OnlineTestSeriesLocationContent location={location} />
      </Suspense>
      <SiteFooter />
    </div>
  );
}
