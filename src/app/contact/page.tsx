import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Clock, FileQuestion, Mail, Phone, ShieldAlert, Upload } from "lucide-react";
import { getSettings } from "@/lib/repo";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Contact Us",
  description:
    "Get help with exam registration, UPI payment verification, screenshot re-uploads, refunds, or privacy requests at Apex Scholar Arena.",
  path: "/contact",
});

async function ContactDetails() {
  await connection();
  const settings = await getSettings();
  const hasEmail = Boolean(settings.contactEmail?.trim());
  const hasPhone = Boolean(settings.contactPhone?.trim());

  return (
    <LegalPageShell
      title="Contact Us"
      subtitle="Need help with exam registration, payment proof verification, results, or policies? Here is how to reach our team."
      activePath="/contact"
    >
      <LegalSection heading="Support Channels">
        {hasEmail || hasPhone ? (
          <div className="grid gap-4 pt-1 sm:grid-cols-2">
            {hasEmail && (
              <a
                href={`mailto:${settings.contactEmail}`}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 transition hover:border-[#2B4EFF]/40 hover:bg-[#2B4EFF]/5"
              >
                <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2B4EFF]/10 text-[#2B4EFF]">
                  <Mail className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Email Support
                  </p>
                  <p className="mt-0.5 truncate text-sm font-extrabold text-[#0B1221]">
                    {settings.contactEmail}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Include your Registration No. for faster help.
                  </p>
                </div>
              </a>
            )}
            {hasPhone && (
              <a
                href={`tel:${settings.contactPhone.replace(/\s+/g, "")}`}
                className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 transition hover:border-[#2B4EFF]/40 hover:bg-[#2B4EFF]/5"
              >
                <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
                  <Phone className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Phone / Helpline
                  </p>
                  <p className="mt-0.5 text-sm font-extrabold text-[#0B1221]">
                    {settings.contactPhone}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    For urgent exam-day or verification issues.
                  </p>
                </div>
              </a>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-xs text-slate-600">
            <p className="font-bold text-[#0B1221]">Online Help &amp; Self-Service</p>
            <p className="mt-1">
              Registered students can track verification status, check admin remarks, and re-upload
              payment screenshots directly from their{" "}
              <Link href="/dashboard" className="font-bold text-[#2B4EFF] hover:underline">
                Student Dashboard
              </Link>{" "}
              or the{" "}
              <Link href="/status" className="font-bold text-[#2B4EFF] hover:underline">
                Track / Re-upload page
              </Link>
              . Direct email and phone contacts are published here whenever enabled by the exam
              administrator.
            </p>
          </div>
        )}

        <div className="mt-3 flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-xs font-medium text-indigo-900">
          <Clock className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
          <span>
            Typical response time: <strong>24–48 business hours</strong> (priority support during
            scheduled exam windows).
          </span>
        </div>
      </LegalSection>

      <LegalSection heading="Quick Self-Service Help">
        <div className="grid gap-4 pt-1 sm:grid-cols-3">
          <Link
            href="/status"
            className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-[#2B4EFF]/40 hover:shadow-sm"
          >
            <Upload className="h-5 w-5 text-[#2B4EFF]" />
            <h3 className="mt-2.5 text-xs font-extrabold text-[#0B1221]">
              Payment / Screenshot Issue
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Missed uploading proof or rejected? Track status and re-upload using your Reg. No.
            </p>
          </Link>

          <Link
            href="/practice"
            className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-[#2B4EFF]/40 hover:shadow-sm"
          >
            <FileQuestion className="h-5 w-5 text-emerald-600" />
            <h3 className="mt-2.5 text-xs font-extrabold text-[#0B1221]">
              Practice &amp; Exam Prep
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Test your browser and get comfortable with the exam interface using our free mock.
            </p>
          </Link>

          <Link
            href="/refund-policy"
            className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-[#2B4EFF]/40 hover:shadow-sm"
          >
            <ShieldAlert className="h-5 w-5 text-amber-600" />
            <h3 className="mt-2.5 text-xs font-extrabold text-[#0B1221]">
              Refund &amp; Privacy Requests
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Review our{" "}
              <span className="font-semibold text-[#2B4EFF]">Refund Policy</span> and{" "}
              <span className="font-semibold text-[#2B4EFF]">Privacy Policy</span> for eligibility
              and data-deletion steps.
            </p>
          </Link>
        </div>
      </LegalSection>

      <LegalSection heading="What to Include When Reaching Out">
        <ul className="list-disc space-y-1.5 pl-5 text-xs sm:text-sm">
          <li>Your registered full name and email address.</li>
          <li>Your unique Registration Number (for exam or payment inquiries).</li>
          <li>The exam name/code and date of the transaction or issue.</li>
          <li>
            A brief description of your request (duplicate payment, account update, data deletion,
            technical error, or result query).
          </li>
        </ul>
      </LegalSection>
    </LegalPageShell>
  );
}

export default function ContactPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] text-sm font-semibold text-slate-500">
          Loading contact details...
        </div>
      }
    >
      <ContactDetails />
    </Suspense>
  );
}
