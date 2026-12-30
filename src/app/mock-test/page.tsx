import Link from "next/link";
import { ArrowRight, BookOpenCheck, Flame, Video } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { EXAM_TOPICS } from "@/lib/exam-topics";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Online Mock Test Series & Live Course Hub (SSC, RRB, Banking, State PSC)",
  description:
    "Explore dedicated online mock test series and live interactive courses for SSC CGL, CHSL, MTS, CPO, RRB NTPC, Group D, IBPS, SBI, UP Police, BPSC, RPSC, MPPSC, MPSC, WBCS, and Web Development.",
  path: "/mock-test",
});

export default function MockTestHubPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-br from-[#060B18] via-[#13214A] to-[#2B4EFF] p-6 text-white shadow-xl sm:p-10">
          <span className="inline-block rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0B1221]">
            National Exam &amp; Course Directory
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Online Mock Test Series &amp; Live Courses by Exam
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-indigo-100 sm:text-base">
            Pick your target competitive exam or skill batch for timed CBT mock tests, bilingual
            Hindi/English practice, daily quizzes, and teacher-led live classes.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/daily-quiz"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-extrabold text-[#0B1221] hover:bg-amber-300"
            >
              <Flame className="h-4 w-4" /> Try Free Daily 50-Q Quiz
            </Link>
            <Link
              href="/locations"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-white/20"
            >
              Browse by State &amp; City
            </Link>
          </div>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {EXAM_TOPICS.map((topic) => (
            <Link
              key={topic.slug}
              href={`/mock-test/${topic.slug}`}
              className="group flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-[#2B4EFF]/50 hover:shadow-lg"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#2B4EFF]">
                    {topic.category}
                  </span>
                  {topic.bilingual && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      EN / हिंदी
                    </span>
                  )}
                </div>
                <h2 className="mt-3 text-base font-extrabold text-[#0B1221] group-hover:text-[#2B4EFF]">
                  {topic.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{topic.tagline}</p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-extrabold text-[#2B4EFF]">
                <span className="inline-flex items-center gap-1">
                  {topic.category === "Tech & Coding" ? (
                    <Video className="h-3.5 w-3.5" />
                  ) : (
                    <BookOpenCheck className="h-3.5 w-3.5" />
                  )}
                  Open Guide
                </span>
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
