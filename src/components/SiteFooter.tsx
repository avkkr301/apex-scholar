import Link from "next/link";
import {
  ArrowUpRight,
  GraduationCap,
  MessageSquareText,
  Phone,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react";

export interface SiteFooterProps {
  siteName?: string;
  tagline?: string;
  contactPhone?: string;
}

const PLATFORM_LINKS = [
  { href: "/exams", label: "All Exams & Syllabus" },
  { href: "/mock-test", label: "Mock Test Hub (SSC / RRB)" },
  { href: "/locations", label: "All-India Cities & States" },
  { href: "/daily-quiz", label: "Daily 50-Q SSC Quiz" },
  { href: "/practice", label: "Free Practice Mock" },
  { href: "/guides", label: "Exam Prep Guides" },
  { href: "/faq", label: "FAQ" },
  { href: "/status", label: "Track / Re-upload Proof" },
] as const;

const ACCOUNT_LINKS = [
  { href: "/signup", label: "Register Now" },
  { href: "/login", label: "Student / Admin Login" },
  { href: "/dashboard", label: "My Dashboard" },
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact Us" },
] as const;

const LEGAL_POLICY_LINKS = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms & Conditions" },
  { href: "/refund-policy", label: "Refund Policy" },
  { href: "/disclaimer", label: "Disclaimer" },
] as const;

export function SiteFooter({
  siteName = "Apex Scholar Arena",
  tagline = "Merit-first, strictly proctored online mock exams and skill assessments for college students with transparent rankings, detailed solutions, and verified certificates.",
  contactPhone,
}: SiteFooterProps) {
  const phone = contactPhone?.trim() || "";
  const year = new Date().getFullYear();

  return (
    <footer className="relative mt-auto overflow-hidden bg-[#060B18] text-slate-300">
      {/* Subtle top accent line */}
      <div
        aria-hidden="true"
        className="h-px w-full bg-gradient-to-r from-transparent via-[#2B4EFF]/70 to-transparent"
      />

      {/* Ambient corner glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-[#2B4EFF]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-12 sm:px-6 sm:pt-16 lg:px-8">
        {/* Main responsive grid */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
          {/* Brand column */}
          <div className="lg:col-span-5">
            <Link href="/" className="group inline-flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2B4EFF] to-[#1E38CC] text-white shadow-lg shadow-blue-950/50 transition group-hover:scale-105">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div className="flex flex-col leading-tight">
                <span className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                  {siteName}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-400">
                  Competitive Exam Platform
                </span>
              </div>
            </Link>

            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">{tagline}</p>

            {/* Trust badges */}
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-200">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Anti-Cheat Proctored
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-200">
                <Trophy className="h-3.5 w-3.5 text-amber-400" />
                Verified Merit Ranks
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-200">
                <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
                Instant Answer Review
              </span>
            </div>

            {/* Support form & optional helpline */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#2B4EFF]/60 hover:bg-[#2B4EFF]/15 hover:text-white"
              >
                <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>Send Us a Message</span>
              </Link>
              {phone && (
                <a
                  href={`tel:${phone.replace(/\s+/g, "")}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#2B4EFF]/60 hover:bg-[#2B4EFF]/15 hover:text-white"
                >
                  <Phone className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>{phone}</span>
                </a>
              )}
            </div>
          </div>

          {/* Link columns: 2-col on mobile, 3-col on sm+ */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7 lg:gap-6 lg:pl-6">
            {/* Platform */}
            <div>
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white">
                Platform
              </h3>
              <ul className="mt-4 space-y-2.5">
                {PLATFORM_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="text-sm text-slate-400 transition hover:text-white"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Company & Account */}
            <div>
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white">
                Account &amp; Info
              </h3>
              <ul className="mt-4 space-y-2.5">
                {ACCOUNT_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="text-sm text-slate-400 transition hover:text-white"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Legal & Policies (full-width row on tiny phones, clean column on sm+) */}
            <div className="col-span-2 border-t border-white/10 pt-6 sm:col-span-1 sm:border-t-0 sm:pt-0">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white">
                Legal &amp; Policies
              </h3>
              <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-1">
                {LEGAL_POLICY_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="inline-flex items-center gap-1 text-sm text-slate-400 transition hover:text-amber-300"
                    >
                      <span>{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>

              <Link
                href="/signup"
                className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-400 hover:text-[#060B18] sm:w-auto"
              >
                <span>Join Next Exam</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Pan-India SEO City Directory Strip */}
        <div className="mt-10 border-t border-white/10 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-300">
              Online Classes &amp; Test Series Across India
            </h3>
            <Link
              href="/locations"
              className="text-[11px] font-bold text-amber-300 hover:underline"
            >
              View All 28 States, 8 UTs &amp; 200+ Cities →
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-slate-400">
            {[
              ["delhi", "Delhi"],
              ["lucknow", "Lucknow"],
              ["prayagraj", "Prayagraj"],
              ["patna", "Patna"],
              ["jaipur", "Jaipur"],
              ["kota", "Kota"],
              ["bhopal", "Bhopal"],
              ["indore", "Indore"],
              ["mumbai", "Mumbai"],
              ["pune", "Pune"],
              ["ahmedabad", "Ahmedabad"],
              ["bengaluru", "Bengaluru"],
              ["hyderabad", "Hyderabad"],
              ["chennai", "Chennai"],
              ["kolkata", "Kolkata"],
              ["ranchi", "Ranchi"],
              ["bhubaneswar", "Bhubaneswar"],
              ["guwahati", "Guwahati"],
              ["chandigarh", "Chandigarh"],
              ["dehradun", "Dehradun"],
              ["kochi", "Kochi"],
              ["nagpur", "Nagpur"],
              ["varanasi", "Varanasi"],
              ["surat", "Surat"],
            ].map(([slug, label]) => (
              <span key={slug} className="inline-flex items-center gap-1.5">
                <Link
                  href={`/online-classes/${slug}`}
                  className="transition hover:text-white"
                >
                  {label} Classes
                </Link>
                <span className="text-slate-600">·</span>
                <Link
                  href={`/online-test-series/${slug}`}
                  className="transition hover:text-amber-300"
                >
                  {label} Tests
                </Link>
              </span>
            ))}
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-center text-xs text-slate-400 sm:flex-row sm:text-left">
          <p className="text-slate-400">
            © {year}{" "}
            <span className="font-semibold text-slate-200">{siteName}</span>. All rights
            reserved.
          </p>

          <nav
            aria-label="Footer legal links"
            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5"
          >
            <Link href="/faq" className="transition hover:text-white">
              FAQ
            </Link>
            <span aria-hidden="true" className="text-white/20">
              •
            </span>
            <Link href="/about" className="transition hover:text-white">
              About
            </Link>
            <span aria-hidden="true" className="text-white/20">
              •
            </span>
            <Link href="/contact" className="transition hover:text-white">
              Contact
            </Link>
            <span aria-hidden="true" className="text-white/20">
              •
            </span>
            <Link href="/privacy-policy" className="transition hover:text-white">
              Privacy
            </Link>
            <span aria-hidden="true" className="text-white/20">
              •
            </span>
            <Link href="/terms" className="transition hover:text-white">
              Terms
            </Link>
            <span aria-hidden="true" className="text-white/20">
              •
            </span>
            <Link href="/refund-policy" className="transition hover:text-white">
              Refunds
            </Link>
            <span aria-hidden="true" className="text-white/20">
              •
            </span>
            <Link href="/disclaimer" className="transition hover:text-white">
              Disclaimer
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
