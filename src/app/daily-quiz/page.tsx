import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { getUserById } from "@/lib/repo";
import {
  DAILY_QUIZ_DURATION_SECONDS,
  DAILY_QUIZ_POOL_LABEL,
  getDailyQuizQuestionsWithCustomBank,
  getIstDateKey,
  getNextIstMidnightIso,
  type DailyQuizQuestion,
  type DailyQuizSection,
} from "@/lib/daily-quiz";
import type { OptionKey } from "@/lib/types";
import { buildPageMetadata, getConfiguredSiteUrl, SEO_CONFIG } from "@/lib/seo";
import { Navbar } from "@/components/Navbar";
import { SiteFooter } from "@/components/SiteFooter";
import { DailyQuizClient } from "@/components/DailyQuizClient";

export const metadata: Metadata = buildPageMetadata({
  title: "Daily Free 50-Question SSC CGL Quiz — Reasoning, GK, Science & Current Affairs",
  description:
    "Auto-updated every 24 hours at midnight IST with 50 fresh SSC CGL-pattern MCQs across Reasoning, GK, General Science & Current Affairs. Instant section-wise analytics & solutions.",
  path: "/daily-quiz",
});

async function DailyQuizContent() {
  await connection();
  const dateKey = getIstDateKey();
  const nextResetAtIso = getNextIstMidnightIso();

  let customPool: DailyQuizQuestion[] = [];
  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("daily_quiz_bank")
      .select("id, topic, text, option_a, option_b, option_c, option_d, correct_option, explanation")
      .eq("active", true)
      .limit(2000);
    if (!error && data) {
      customPool = data.map((r) => ({
        id: `db-${r.id}`,
        topic: r.topic as DailyQuizSection,
        text: String(r.text ?? ""),
        options: {
          A: String(r.option_a ?? ""),
          B: String(r.option_b ?? ""),
          C: String(r.option_c ?? ""),
          D: String(r.option_d ?? ""),
        },
        correctOption: String(r.correct_option ?? "A") as OptionKey,
        explanation: String(r.explanation ?? ""),
      }));
    }
  } catch {
    customPool = [];
  }

  const questions = getDailyQuizQuestionsWithCustomBank(dateKey, customPool);

  let initialUser: { name: string; college: string } | null = null;
  try {
    const session = await getSession();
    if (session) {
      const profile = await getUserById(session.userId);
      if (profile) {
        initialUser = {
          name: profile.name,
          college: profile.college ?? "",
        };
      }
    }
  } catch {
    initialUser = null;
  }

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
        timeSeconds: Number(r.time_seconds ?? DAILY_QUIZ_DURATION_SECONDS),
      }));
    }
  } catch {
    leaderboard = [];
  }

  const siteUrl = getConfiguredSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Quiz",
    name: `Daily 50-Question SSC CGL Challenge (${dateKey}) — ${SEO_CONFIG.siteName}`,
    about: "Reasoning, General Knowledge, General Science & Current Affairs",
    educationalLevel: "SSC CGL / Competitive Exams",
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
            {DAILY_QUIZ_POOL_LABEL} Question Pool • Auto-Updated Every 24 Hours (00:00 IST)
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Daily 50-Question Reasoning, GK, Science &amp; Current Affairs Quiz
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            50 balanced advance-level MCQs refreshed daily — 35-minute timer, section-wise accuracy
            breakdown, full explanations, and automatic day-by-day profile tracking.
          </p>
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <DailyQuizClient
          dateKey={dateKey}
          questions={questions}
          initialLeaderboard={leaderboard}
          durationSeconds={DAILY_QUIZ_DURATION_SECONDS}
          nextResetAtIso={nextResetAtIso}
          initialUser={initialUser}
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
          Loading daily 50-question quiz...
        </div>
      }
    >
      <DailyQuizContent />
    </Suspense>
  );
}
