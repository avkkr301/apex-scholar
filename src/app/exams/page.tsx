import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Calendar, Clock, FileCheck2, ShieldCheck } from "lucide-react";
import { listExams } from "@/lib/repo";
import { formatDateTime, formatINR, getExamStatusMeta } from "@/lib/format";
import { buildPageMetadata, getConfiguredSiteUrl, SEO_CONFIG } from "@/lib/seo";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = buildPageMetadata({
  title: "All Upcoming Proctored Mock Exams & Online Assessments",
  description:
    "Browse all upcoming and live proctored online mock exams on Apex Scholar Arena. Check syllabus, exam dates, marking schemes, duration, and register online.",
  path: "/exams",
});

async function ExamsDirectoryContent() {
  await connection();
  const allExams = await listExams();
  const exams = allExams
    .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED")
    .sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime());

  const siteUrl = getConfiguredSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `Upcoming Exams | ${SEO_CONFIG.siteName}`,
    description:
      "Directory of scheduled proctored online mock exams and skill assessments for college students.",
    ...(siteUrl ? { url: `${siteUrl}/exams` } : {}),
    mainEntity: {
      "@type": "ItemList",
      itemListElement: exams.map((e, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: e.title,
        ...(siteUrl ? { url: `${siteUrl}/exams/${encodeURIComponent(e.code.toLowerCase())}` } : {}),
      })),
    },
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8FC]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <Navbar />

      <section className="bg-[#060B18] text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
            Official Assessment Catalog
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Online Proctored Mock Exams &amp; Assessments
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            Explore full syllabus details, marking schemes, duration, and exam dates for every
            upcoming assessment — each with instant rankings, detailed solutions, and verified merit
            certificates.
          </p>
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {exams.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            New exams are being scheduled right now. Try our{" "}
            <Link href="/practice" className="font-bold text-[#2B4EFF] hover:underline">
              Free Practice Mock
            </Link>{" "}
            while you wait!
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {exams.map((exam) => {
              const meta = getExamStatusMeta(exam.status);
              const slug = encodeURIComponent(exam.code.toLowerCase());
              return (
                <article
                  key={exam.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-[#2B4EFF]/50 hover:shadow-md"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#2B4EFF]">
                        {exam.code}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.bg} ${meta.text} ${meta.border}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <p className="mt-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      {exam.category}
                    </p>
                    <h2 className="mt-1 text-xl font-extrabold text-[#0B1221]">
                      <Link href={`/exams/${slug}`} className="hover:text-[#2B4EFF]">
                        {exam.title}
                      </Link>
                    </h2>
                    <p className="mt-2 line-clamp-3 text-sm text-slate-600">{exam.description}</p>

                    <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#2B4EFF]" />
                        {formatDateTime(exam.examDate)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#2B4EFF]" />
                        {exam.durationMinutes} min
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <FileCheck2 className="h-3.5 w-3.5 text-slate-400" />
                        {exam.plannedQuestions && exam.plannedQuestions > 0
                          ? `${exam.plannedQuestions} MCQs`
                          : "Pattern TBA"}
                        {exam.plannedMarks && exam.plannedMarks > 0
                          ? ` • ${exam.plannedMarks}M`
                          : ""}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        {exam.negativeMarks > 0 ? `−${exam.negativeMarks} Neg.` : "No Neg. Marks"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">
                        Registration Fee
                      </p>
                      <p className="text-lg font-extrabold text-[#0B1221]">
                        {exam.fee > 0 ? formatINR(exam.fee) : "FREE"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/exams/${slug}`}
                        className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0B1221] hover:bg-slate-50"
                      >
                        Full Syllabus
                      </Link>
                      <Link
                        href={`/signup?examId=${exam.id}`}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
                      >
                        Register <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

export default function ExamsDirectoryPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] text-sm font-semibold text-slate-500">
          Loading exams catalog...
        </div>
      }
    >
      <ExamsDirectoryContent />
    </Suspense>
  );
}
