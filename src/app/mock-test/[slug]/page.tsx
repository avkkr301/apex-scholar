import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowRight,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  MapPin,
  ShieldCheck,
  Video,
} from "lucide-react";
import { EXAM_TOPICS, getExamTopicBySlug } from "@/lib/exam-topics";
import { getLocationBySlug } from "@/lib/india-locations";
import { listExams } from "@/lib/repo";
import { formatDateTime, getExamStatusMeta } from "@/lib/format";
import { buildPageMetadata, getConfiguredSiteUrl } from "@/lib/seo";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const topic = getExamTopicBySlug(slug);
  if (!topic) {
    return buildPageMetadata({
      title: "Mock Test Guide Not Found",
      description: "Browse online mock tests and live courses on Apex Scholar Arena.",
      noIndex: true,
    });
  }
  return buildPageMetadata({
    title: `${topic.title} — Apex Scholar Arena`,
    description: topic.description,
    path: `/mock-test/${encodeURIComponent(topic.slug)}`,
  });
}

async function MockTestTopicContent({ slug }: { slug: string }) {
  await connection();
  const topic = getExamTopicBySlug(slug);
  if (!topic) notFound();

  const allExams = await listExams().catch(() => []);
  const activeExams = allExams
    .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED")
    .slice(0, 6);

  const baseUrl = getConfiguredSiteUrl();
  const canonicalUrl = `${baseUrl}/mock-test/${encodeURIComponent(topic.slug)}`;
  const faqs = [
    {
      q: `How do I start ${topic.shortName} practice on Apex Scholar Arena?`,
      a: `Create a free student account, open your dashboard, and register for any live or upcoming CBT assessment — or immediately try the free Daily 50-Question SSC CGL practice quiz.`,
    },
    {
      q: `Are solutions and rankings provided after the ${topic.shortName} test?`,
      a: `Yes. Once results are published, you get All-India rank percentile, accuracy breakdown, question-by-question explanations, retry-wrong-questions practice, and a printable verified certificate.`,
    },
    {
      q: `Can I practice from my mobile phone?`,
      a: `Yes. Both our online test interface and interactive live classes are built mobile-first for Android, iOS, and laptop browsers.`,
    },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: baseUrl },
          { "@type": "ListItem", position: 2, name: "Mock Test Hub", item: `${baseUrl}/mock-test` },
          { "@type": "ListItem", position: 3, name: topic.shortName, item: canonicalUrl },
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
    ],
  };

  const related = EXAM_TOPICS.filter((t) => t.slug !== topic.slug).slice(0, 6);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <nav className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
        <Link href="/" className="hover:text-[#2B4EFF]">Home</Link>
        <span>/</span>
        <Link href="/mock-test" className="hover:text-[#2B4EFF]">Mock Tests</Link>
        <span>/</span>
        <span className="text-[#0B1221]">{topic.shortName}</span>
      </nav>

      <section className="mt-5 rounded-3xl bg-gradient-to-br from-[#060B18] via-[#13214A] to-[#2B4EFF] p-6 text-white shadow-xl sm:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold uppercase text-[#0B1221]">
            {topic.category}
          </span>
          <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-bold">
            {topic.pattern}
          </span>
        </div>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
          {topic.title}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-indigo-100 sm:text-base">
          {topic.description}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={topic.category === "Tech & Coding" ? "/dashboard?tab=live-classes" : "/exams"}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-xs font-extrabold text-[#0B1221] hover:bg-amber-300"
          >
            {topic.category === "Tech & Coding" ? (
              <Video className="h-4 w-4" />
            ) : (
              <BookOpenCheck className="h-4 w-4" />
            )}
            {topic.category === "Tech & Coding" ? "Explore Live Batch" : "Start Mock Exams"}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/daily-quiz"
            className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-xs font-extrabold text-white hover:bg-white/20"
          >
            <Flame className="h-4 w-4 text-amber-300" /> Free Daily 50-Q Quiz
          </Link>
        </div>
      </section>

      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-extrabold text-[#0B1221]">
          Core Subjects &amp; Syllabus Focus
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {topic.subjects.map((sub) => (
            <div
              key={sub}
              className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-bold text-[#0B1221]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{sub}</span>
            </div>
          ))}
        </div>
      </section>

      {activeExams.length > 0 && topic.category !== "Tech & Coding" && (
        <section className="mt-8 space-y-4">
          <h2 className="text-xl font-extrabold text-[#0B1221]">
            Live &amp; Upcoming Assessments
          </h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {activeExams.map((exam) => {
              const meta = getExamStatusMeta(exam.status);
              return (
                <article
                  key={exam.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#2B4EFF]">
                        {exam.code}
                      </span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${meta.bg} ${meta.text} ${meta.border}`}>
                        {meta.label}
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-extrabold text-[#0B1221]">{exam.title}</h3>
                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600">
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
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs font-bold text-slate-700"
                    >
                      Syllabus
                    </Link>
                    <Link
                      href={`/signup?examId=${encodeURIComponent(exam.id)}`}
                      className="flex-1 rounded-xl bg-[#2B4EFF] px-3 py-2 text-center text-xs font-extrabold text-white"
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

      {/* Top States for this Exam */}
      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0B1221]">
          <MapPin className="h-4 w-4 text-[#2B4EFF]" /> Popular States Preparing for {topic.shortName}
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {topic.topStates.map((stSlug) => {
            const loc = getLocationBySlug(stSlug);
            if (!loc) return null;
            return (
              <Link
                key={stSlug}
                href={`/${topic.category === "Tech & Coding" ? "online-classes" : "online-test-series"}/${stSlug}`}
                className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100"
              >
                {loc.name}
              </Link>
            );
          })}
          <Link
            href="/locations"
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            All India States &amp; Cities →
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B1221]">
          <ShieldCheck className="h-5 w-5 text-emerald-600" /> FAQs — {topic.shortName}
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {faqs.map((f) => (
            <div key={f.q} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <h3 className="text-xs font-extrabold text-[#0B1221]">{f.q}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Related Topics */}
      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-[#0B1221]">Explore More Test Series &amp; Live Batches</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {related.map((r) => (
            <Link
              key={r.slug}
              href={`/mock-test/${r.slug}`}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#2B4EFF] hover:text-[#2B4EFF]"
            >
              {r.shortName}
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

export default async function MockTestTopicPage({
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
          <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 text-center text-sm text-slate-500">
            Loading test series...
          </div>
        }
      >
        <MockTestTopicContent slug={slug} />
      </Suspense>
      <SiteFooter />
    </div>
  );
}
