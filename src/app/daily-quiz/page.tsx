import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getDailyQuizQuestions, getIstDateKey } from "@/lib/daily-quiz";
import { buildPageMetadata, getConfiguredSiteUrl, SEO_CONFIG } from "@/lib/seo";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { DailyQuizClient } from "@/components/DailyQuizClient";

export const metadata: Metadata = buildPageMetadata({
  title: "Daily Free 5-Question Aptitude, Reasoning & GK Quiz",
  description:
    "Play today's free 2-minute daily quiz with 5 fresh Aptitude, Reasoning, GK & CS/SQL MCQs. Build your streak, check explanations, and climb today's leaderboard.",
  path: "/daily-quiz",
});

async function DailyQuizContent() {
  await connection();
  const dateKey = getIstDateKey();
  const questions = getDailyQuizQuestions(dateKey);

  let leaderboard: {
    id: string;
    playerName: string;
    college: string;
    score: number;
    timeSeconds: number;
  }[] = [];

  try {
    const sb = getSupabaseAdmin();
    const { data } = await sb
      .from("daily_quiz_scores")
      .select("id, player_name, college, score, time_seconds")
      .eq("quiz_date", dateKey)
      .order("score", { ascending: false })
      .order("time_seconds", { ascending: true })
      .limit(15);
    if (data) {
      leaderboard = data.map((r) => ({
        id: String(r.id),
        playerName: String(r.player_name ?? "Student"),
        college: String(r.college ?? "—"),
        score: Number(r.score ?? 0),
        timeSeconds: Number(r.time_seconds ?? 120),
      }));
    }
  } catch {
    leaderboard = [];
  }

  const siteUrl = getConfiguredSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Quiz",
    name: `Daily 5-Question Challenge (${dateKey}) — ${SEO_CONFIG.siteName}`,
    about: "Aptitude, Logical Reasoning, General Knowledge & Computer Science",
    educationalLevel: "College / Competitive Exams",
    url: `${siteUrl}/daily-quiz`,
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
            Free Daily Practice • No Login Required
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Daily 5-Question Aptitude &amp; GK Challenge
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            Spend 2 minutes every day sharpening your speed across Aptitude, Reasoning, General
            Knowledge, and CS/SQL — with instant step-by-step solutions and streak tracking.
          </p>
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <DailyQuizClient
          dateKey={dateKey}
          questions={questions}
          initialLeaderboard={leaderboard}
        />
      </main>

      <SiteFooter />
    </div>
  );
}

export default function DailyQuizPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] text-sm font-semibold text-slate-500">
          Loading daily quiz...
        </div>
      }
    >
      <DailyQuizContent />
    </Suspense>
  );
}
