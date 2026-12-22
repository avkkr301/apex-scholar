import type { Metadata } from "next";
import Link from "next/link";
import { Award, BarChart3, CheckCircle2, GraduationCap, ShieldCheck, Trophy } from "lucide-react";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "About Us",
  description:
    "Learn about Apex Scholar Arena — our mission to deliver fair, strictly proctored competitive exams, transparent rankings, and scholarship prizes for college students.",
  path: "/about",
});

const PILLARS = [
  {
    icon: ShieldCheck,
    title: "Strict Anti-Cheat Integrity",
    body: "Fullscreen lock, tab-switch detection, diagonal student watermarks, randomized options, and real-time proctoring keep every contest fair for honest students.",
  },
  {
    icon: BarChart3,
    title: "Transparent Rankings & Answer Keys",
    body: "After results are published, every participant keeps permanent access to their rank card, accuracy stats, question-by-question answer review, and printable certificate.",
  },
  {
    icon: Trophy,
    title: "Merit-Based Rewards",
    body: "Top-ranked students earn advertised cash scholarship prizes (such as ₹10,000 topper awards) and verified digital merit certificates without bias or favoritism.",
  },
  {
    icon: GraduationCap,
    title: "Built for College Students",
    body: "Designed specifically for undergraduate and postgraduate learners across India looking to benchmark problem-solving, aptitude, coding, and core academic skills.",
  },
];

export default function AboutPage() {
  return (
    <LegalPageShell
      title="About Us"
      subtitle="Apex Scholar Arena is a merit-first online competitive examination platform built to help college students test their skills fairly, learn from every attempt, and earn recognition."
      activePath="/about"
    >
      <LegalSection heading="Our Mission">
        <p>
          <strong>Apex Scholar Arena</strong> was created with a simple goal: give ambitious college
          students a trustworthy, fast, and genuinely fair arena to compete against peers beyond
          their own classroom. Traditional online quizzes often lack integrity checks or leave
          participants without meaningful feedback. We combine strict browser proctoring,
          auto-graded transparent results, and permanent answer-key reviews so every exam builds
          real confidence and measurable skill.
        </p>
      </LegalSection>

      <LegalSection heading="What Makes Us Different">
        <div className="grid gap-4 pt-1 sm:grid-cols-2">
          {PILLARS.map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-1.5"
            >
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#2B4EFF]/10 text-[#2B4EFF]">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-extrabold text-[#0B1221]">{title}</h3>
              <p className="text-xs leading-relaxed text-slate-600">{body}</p>
            </div>
          ))}
        </div>
      </LegalSection>

      <LegalSection heading="Who Can Participate">
        <p>
          Our examinations are open to students enrolled in recognized colleges, universities, and
          technical institutes across streams including:
        </p>
        <ul className="grid gap-2 pt-1 sm:grid-cols-2">
          {[
            "B.Tech / B.E. & M.Tech (All Branches)",
            "BCA, B.Sc (CS / IT / Science) & MCA",
            "BBA, B.Com & MBA",
            "Diploma & Undergraduate General Streams",
          ].map((item) => (
            <li key={item} className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </LegalSection>

      <LegalSection heading="How We Operate Responsibly">
        <p>
          Exam registration fees are verified manually against submitted payment screenshots stored
          in private, access-controlled cloud storage. Raw payment identifiers of administrators are
          never exposed publicly. Results are calculated automatically from administrator-configured
          answer keys and remain accessible inside each participant&apos;s dashboard.
        </p>
      </LegalSection>

      <LegalSection heading="Ready to Get Started?">
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#1E38CC]"
          >
            <Award className="h-4 w-4" /> Create Student Account
          </Link>
          <Link
            href="/practice"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-[#0B1221] transition hover:bg-slate-50"
          >
            Try Free Practice Mock
          </Link>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            Contact Support
          </Link>
        </div>
      </LegalSection>
    </LegalPageShell>
  );
}
