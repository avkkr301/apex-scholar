import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, Brain, Calculator, CheckCircle2, Code2, Timer } from "lucide-react";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Exam Prep Guides & Study Cheat-Sheets",
  description:
    "Free study guides, quantitative aptitude formulas, DSA & SQL quick revision, reasoning tactics, and negative-marking strategies for college competitive exams.",
  path: "/guides",
});

const GUIDES = [
  {
    id: "quant",
    icon: Calculator,
    badge: "Quantitative Aptitude",
    title: "High-Yield Aptitude Formulas for Timed Exams",
    summary:
      "Most competitive aptitude questions repeat the same 6 formula families. Memorizing shortcuts lets you solve them in under 40 seconds.",
    points: [
      "Speed, Time & Distance: To convert m/s → km/h multiply by 18/5; km/h → m/s multiply by 5/18.",
      "Percentages & Profit/Loss: If marked +M% above CP and discounted D%, net % change = M − D − (M×D)/100.",
      "Work & Pipes: Combined rate = 1/A + 1/B = (A+B)/(A×B). Total time = (A×B)/(A+B).",
      "Averages: For any arithmetic progression (like consecutive odd/even numbers), Average = Middle term = (First + Last)/2.",
      "Probability Basics: Always list favorable outcomes carefully on dice/coin questions before reducing the fraction.",
    ],
  },
  {
    id: "coding-sql",
    icon: Code2,
    badge: "Computer Science & SQL",
    title: "DSA, Time Complexity & SQL Quick Revision",
    summary:
      "Essential fundamentals tested across BCA, B.Sc CS, MCA, and B.Tech competitive Olympiads and campus placement screeners.",
    points: [
      "Big-O Order (fastest → slowest): O(1) < O(log n) < O(n) < O(n log n) < O(n²) < O(2ⁿ).",
      "Guaranteed O(n log n) Sorting: Merge Sort & Heap Sort always stay O(n log n); Quick Sort degrades to O(n²) in worst case.",
      "Stack vs Queue: Stack is LIFO (recursion, undo, expression parsing); Queue is FIFO (BFS, scheduling).",
      "SQL Filtering: WHERE filters individual rows before grouping; HAVING filters aggregated groups after GROUP BY.",
      "Common HTTP Codes: 200 OK, 301 Redirect, 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 500 Server Error.",
    ],
  },
  {
    id: "reasoning-gk",
    icon: Brain,
    badge: "Reasoning & GK",
    title: "Scoring Fast in Logical Reasoning & General Awareness",
    summary:
      "GK and verbal reasoning sections act as rank boosters because they consume far less time per question than math calculations.",
    points: [
      "Number Series Checklist: Test constant difference → second difference → ×2/+k pattern → squares/cubes → alternating pairs.",
      "Blood Relations Tip: Always draw a simple top-down family tree and decode phrases backwards ('my father's mother' → grandmother).",
      "Syllogisms & Statements: Use quick mental Venn diagrams rather than relying on intuition.",
      "Static GK Priority: Indian Constitution key articles (14, 19, 21, 32), SI units, national institutions (NPCI, RBI, SEBI, ISRO), and core science laws.",
    ],
  },
  {
    id: "strategy",
    icon: Timer,
    badge: "Exam Strategy",
    title: "How to Beat Timer Pressure & Negative Marking",
    summary:
      "Winning Rank #1 is rarely about knowing every answer — it's about accuracy, smart skipping, and speed tie-breakers.",
    points: [
      "Use the 2-Pass Method: In Pass 1, answer every question you know in under 30 seconds and mark tricky ones for review.",
      "Know When to Guess: With −0.5 negative marking on +4 questions, guessing among 2 eliminated options has positive expected value (+1.75 avg); blind 4-option guessing is risky.",
      "Watch the Tie-Breaker: Ties are broken by completion time first, then fewer violation strikes — submit cleanly once reviewed.",
      "Do a Pre-Flight Check: Close background tabs, plug in your charger, stay in Fullscreen Mode, and test the interface on the free Practice Mock first.",
    ],
  },
];

export default function GuidesPage() {
  return (
    <LegalPageShell
      title="Exam Prep Guides & Cheat-Sheets"
      subtitle="Free, practical revision notes created for Indian college students preparing for aptitude, coding, reasoning, and general knowledge contests."
      activePath="/guides"
    >
      <LegalSection heading="How to Use These Guides">
        <p>
          Whether you are competing for the <strong>₹10,000 topper prize</strong> or benchmarking
          yourself ahead of campus placements, these quick-reference guides highlight the core
          concepts that appear most frequently in timed MCQ competitions. Pair them with our{" "}
          <Link href="/practice" className="font-bold text-[#2B4EFF] hover:underline">
            Free Practice Mock
          </Link>{" "}
          to build speed under real exam conditions.
        </p>
      </LegalSection>

      {GUIDES.map(({ id, icon: Icon, badge, title, summary, points }) => (
        <LegalSection key={id} heading={title}>
          <div className="flex flex-wrap items-center gap-2 pb-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-extrabold text-[#2B4EFF]">
              <Icon className="h-3.5 w-3.5" />
              {badge}
            </span>
          </div>
          <p className="text-sm text-slate-600">{summary}</p>
          <ul className="mt-3 space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            {points.map((pt) => (
              <li key={pt} className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </LegalSection>
      ))}

      <LegalSection heading="Ready to Test Your Speed?">
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/practice"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1E38CC]"
          >
            <BookOpen className="h-4 w-4" /> Start Free Practice Mock
          </Link>
          <Link
            href="/#exams"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-[#0B1221] hover:bg-slate-50"
          >
            Browse Upcoming Exams <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </LegalSection>
    </LegalPageShell>
  );
}
