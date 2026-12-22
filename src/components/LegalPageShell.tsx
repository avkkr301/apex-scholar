import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";
import { Navbar } from "./Navbar";

export const LEGAL_LINKS = [
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact Us" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms & Conditions" },
  { href: "/refund-policy", label: "Refund Policy" },
  { href: "/disclaimer", label: "Disclaimer" },
] as const;

interface LegalPageShellProps {
  title: string;
  subtitle: string;
  lastUpdated?: string;
  activePath: string;
  children: React.ReactNode;
}

export function LegalPageShell({
  title,
  subtitle,
  lastUpdated = "December 22, 2026",
  activePath,
  children,
}: LegalPageShellProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FC]">
      <Navbar />

      <section className="border-b border-slate-200 bg-[#060B18] text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </Link>
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-bold text-indigo-200">
            <ShieldCheck className="h-3.5 w-3.5" /> Trust, Transparency &amp; Policies
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">{subtitle}</p>
          <p className="mt-3 text-xs text-slate-400">Last updated: {lastUpdated}</p>
        </div>
      </section>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Sidebar quick navigation */}
        <aside className="lg:col-span-3">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="mb-3 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <FileText className="h-3.5 w-3.5" /> Quick Links
            </p>
            <nav className="space-y-1">
              {LEGAL_LINKS.map((item) => {
                const active = activePath === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`block rounded-xl px-3 py-2 text-xs font-bold transition ${
                      active
                        ? "bg-[#2B4EFF] text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-[#0B1221]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main document body */}
        <article className="lg:col-span-9 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10 space-y-6 text-sm leading-relaxed text-slate-700">
          {children}
        </article>
      </main>

      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-7 text-xs text-slate-500 sm:px-6 lg:px-8">
          <p className="font-bold text-[#0B1221]">
            © {new Date().getFullYear()} Apex Scholar Arena. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {LEGAL_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="font-semibold text-slate-600 hover:text-[#2B4EFF] hover:underline"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2.5 border-b border-slate-100 pb-6 last:border-b-0 last:pb-0">
      <h2 className="text-lg font-extrabold text-[#0B1221]">{heading}</h2>
      {children}
    </section>
  );
}
