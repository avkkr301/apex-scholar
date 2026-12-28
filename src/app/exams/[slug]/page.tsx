import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldCheck,
} from "lucide-react";
import { listExams, listTopResultsByExam, type PublicLeaderboardEntry } from "@/lib/repo";
import { formatDateTime, formatINR, formatTimeTaken, getExamStatusMeta } from "@/lib/format";
import { buildPageMetadata, getConfiguredSiteUrl, SEO_CONFIG } from "@/lib/seo";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";

async function findPublicExam(slug: string) {
  const decoded = decodeURIComponent(slug).trim().toLowerCase();
  const exams = await listExams();
  return (
    exams.find(
      (e) =>
        e.visibleOnLanding &&
        e.status !== "ARCHIVED" &&
        (e.code.toLowerCase() === decoded || e.id.toLowerCase() === decoded)
    ) ?? null
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const exam = await findPublicExam(slug);
    if (!exam) {
      return buildPageMetadata({
        title: "Exam Not Found",
        description: "The requested exam assessment could not be found.",
        noIndex: true,
      });
    }
    const patternBits = [
      exam.plannedQuestions && exam.plannedQuestions > 0 ? `${exam.plannedQuestions} MCQs` : null,
      exam.plannedMarks && exam.plannedMarks > 0 ? `${exam.plannedMarks} Marks` : null,
      `${exam.durationMinutes} min`,
      exam.negativeMarks > 0 ? `−${exam.negativeMarks} negative marking` : "no negative marking",
    ].filter(Boolean);

    return buildPageMetadata({
      title: `${exam.title} (${exam.code}) — Syllabus, Date & Online Mock Test`,
      description: `${exam.description} Pattern: ${patternBits.join(", ")}. Register online for instant rankings, full solutions, and a verified merit certificate.`,
      path: `/exams/${encodeURIComponent(exam.code.toLowerCase())}`,
    });
  } catch {
    return buildPageMetadata({
      title: "Online Mock Exam Details",
      description: SEO_CONFIG.description,
      path: "/exams",
    });
  }
}

async function ExamDetailContent({ slug }: { slug: string }) {
  await connection();
  const allExams = await listExams();
  const decoded = decodeURIComponent(slug).trim().toLowerCase();
  const exam = allExams.find(
    (e) =>
      e.visibleOnLanding &&
      e.status !== "ARCHIVED" &&
      (e.code.toLowerCase() === decoded || e.id.toLowerCase() === decoded)
  );

  if (!exam) {
    notFound();
  }

  const meta = getExamStatusMeta(exam.status);
  const related = allExams
    .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED" && e.id !== exam.id)
    .slice(0, 3);

  const realResults: PublicLeaderboardEntry[] = exam.resultsPublished
    ? (await listTopResultsByExam([exam.id], 5)).get(exam.id) ?? []
    : [];

  // Keep negative-marking instructions 100% synced with admin setting
  const cleanedInstructions = exam.instructions.filter((rule) => {
    if (exam.negativeMarks > 0 && /no\s+negative\s+mark/i.test(rule)) return false;
    return true;
  });
  const markingLine =
    exam.negativeMarks > 0
      ? `Negative marking applies: −${exam.negativeMarks} mark(s) deducted for each incorrect answer.`
      : "No negative marking in this exam — attempt all questions confidently.";
  const displayInstructions = [
    markingLine,
    ...cleanedInstructions.filter(
      (r) => !(exam.negativeMarks === 0 && /no\s+negative\s+mark/i.test(r))
    ),
  ];

  const siteUrl = getConfiguredSiteUrl();
  const examUrl = siteUrl ? `${siteUrl}/exams/${encodeURIComponent(exam.code.toLowerCase())}` : undefined;
  const endDate = new Date(new Date(exam.examDate).getTime() + exam.durationMinutes * 60_000).toISOString();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "EducationEvent",
        name: exam.title,
        description: exam.description,
        startDate: exam.examDate,
        endDate,
        eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
        eventStatus: "https://schema.org/EventScheduled",
        organizer: {
          "@type": "EducationalOrganization",
          name: SEO_CONFIG.siteName,
          ...(siteUrl ? { url: siteUrl } : {}),
        },
        ...(examUrl ? { url: examUrl } : {}),
        location: {
          "@type": "VirtualLocation",
          ...(examUrl ? { url: examUrl } : {}),
        },
        offers: {
          "@type": "Offer",
          price: exam.fee,
          priceCurrency: "INR",
          availability: "https://schema.org/InStock",
          ...(siteUrl ? { url: `${siteUrl}/signup?examId=${exam.id}` } : {}),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", ...(siteUrl ? { item: `${siteUrl}/` } : {}) },
          { "@type": "ListItem", position: 2, name: "Exams", ...(siteUrl ? { item: `${siteUrl}/exams` } : {}) },
          { "@type": "ListItem", position: 3, name: exam.title, ...(examUrl ? { item: examUrl } : {}) },
        ],
      },
    ],
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8FC]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <Navbar />

      <section className="bg-[#060B18] text-white">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <Link href="/exams" className="inline-flex items-center gap-1 hover:text-white">
              <ArrowLeft className="h-3.5 w-3.5" /> All Exams
            </Link>
            <span>/</span>
            <span className="font-mono font-bold text-amber-300">{exam.code}</span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-indigo-400/40 bg-indigo-500/20 px-3 py-1 text-[11px] font-bold text-indigo-200">
              {exam.category}
            </span>
            <span className={`rounded-full border px-3 py-1 text-[11px] font-bold ${meta.bg} ${meta.text} ${meta.border}`}>
              {meta.label}
            </span>
          </div>

          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
            {exam.title}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
            {exam.description}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Link
              href={`/signup?examId=${exam.id}`}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#2B4EFF] px-6 py-3.5 text-sm font-extrabold text-white shadow-lg hover:bg-[#1E38CC]"
            >
              Register Now ({exam.fee > 0 ? formatINR(exam.fee) : "FREE"})
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/practice"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-bold text-white hover:bg-white/10"
            >
              Try Free Practice Mock
            </Link>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        {/* Pattern KPIs */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <Calendar className="h-4 w-4 text-[#2B4EFF]" />
            <p className="mt-2 text-[10px] font-bold uppercase text-slate-400">Exam Date</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#0B1221]">
              {formatDateTime(exam.examDate)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <Clock className="h-4 w-4 text-[#2B4EFF]" />
            <p className="mt-2 text-[10px] font-bold uppercase text-slate-400">Duration</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#0B1221]">
              {exam.durationMinutes} Minutes
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <FileCheck2 className="h-4 w-4 text-[#2B4EFF]" />
            <p className="mt-2 text-[10px] font-bold uppercase text-slate-400">Pattern</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#0B1221]">
              {exam.plannedQuestions && exam.plannedQuestions > 0
                ? `${exam.plannedQuestions} MCQs`
                : "Pattern TBA"}
              {exam.plannedMarks && exam.plannedMarks > 0 ? ` • ${exam.plannedMarks}M` : ""}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <p className="mt-2 text-[10px] font-bold uppercase text-slate-400">Negative Marking</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#0B1221]">
              {exam.negativeMarks > 0 ? `−${exam.negativeMarks} Marks` : "None"}
            </p>
          </div>
        </div>

        {/* What's Included */}
        <div className="grid gap-4 rounded-3xl border border-indigo-200 bg-indigo-50/50 p-6 sm:grid-cols-3">
          <div className="flex items-start gap-3">
            <BarChart3 className="mt-0.5 h-5 w-5 shrink-0 text-[#2B4EFF]" />
            <div>
              <p className="text-sm font-extrabold text-[#0B1221]">All-India Rank &amp; Stats</p>
              <p className="text-xs text-slate-600">Accuracy, score, and completion speed breakdown.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <BookOpenCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-extrabold text-[#0B1221]">Permanent Answer Key</p>
              <p className="text-xs text-slate-600">Review every question &amp; explanation anytime.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Award className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-extrabold text-[#0B1221]">Verified Certificate</p>
              <p className="text-xs text-slate-600">Downloadable PDF merit &amp; participation certificate.</p>
            </div>
          </div>
        </div>

        {/* Instructions */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-extrabold text-[#0B1221]">
            Syllabus Notes, Marking Scheme &amp; Exam Rules
          </h2>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
            {displayInstructions.map((rule, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{rule}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
            <strong>Tie-Break Policy:</strong> Ranked by (1) Higher Score, (2) Faster Completion
            Time, and (3) Fewer Integrity Violations. Passing benchmark:{" "}
            <strong>{exam.passingPercentage}%</strong>. Max allowed strikes:{" "}
            <strong>{exam.maxTabSwitches}</strong>.
          </p>
        </section>

        {/* Published Leaderboard (if real results exist) */}
        {realResults.length > 0 && (
          <section className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-xl font-extrabold text-[#0B1221]">
              Official Published Top Scorers
            </h2>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">College</th>
                    <th className="px-4 py-3 text-right">Score</th>
                    <th className="px-4 py-3 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {realResults.map((r) => (
                    <tr key={r.rank}>
                      <td className="px-4 py-3 font-mono font-extrabold text-[#2B4EFF]">#{r.rank}</td>
                      <td className="px-4 py-3 font-bold text-[#0B1221]">{r.studentName}</td>
                      <td className="px-4 py-3 text-slate-600">{r.college}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold">
                        {r.score}/{r.totalMarks}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600">
                        {formatTimeTaken(r.timeTakenSeconds)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Related Exams */}
        {related.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-lg font-extrabold text-[#0B1221]">Other Upcoming Exams</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {related.map((r) => (
                <Link
                  key={r.id}
                  href={`/exams/${encodeURIComponent(r.code.toLowerCase())}`}
                  className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-[#2B4EFF]/50 hover:shadow-sm"
                >
                  <p className="font-mono text-[11px] font-bold text-[#2B4EFF]">{r.code}</p>
                  <p className="mt-1 text-sm font-extrabold text-[#0B1221]">{r.title}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {formatDateTime(r.examDate)} • {r.durationMinutes} min
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

export default async function ExamDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] text-sm font-semibold text-slate-500">
          Loading exam details...
        </div>
      }
    >
      <ExamDetailContent slug={slug} />
    </Suspense>
  );
}
