import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Clock, FileQuestion, MessageSquareText, Phone, ShieldAlert, Upload } from "lucide-react";
import { getSettings } from "@/lib/repo";
import { ContactForm } from "@/components/ContactForm";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Contact Us",
  description:
    "Send us a message directly through the Apex Scholar Arena contact form for help with exam registration, UPI verification, refunds, or privacy requests.",
  path: "/contact",
});

async function ContactDetails() {
  await connection();
  const settings = await getSettings();
  const hasPhone = Boolean(settings.contactPhone?.trim());

  return (
    <LegalPageShell
      title="Contact Us"
      subtitle="Submit your question using our official contact form below. Every message goes straight to our admin team for review."
      activePath="/contact"
      contactPhone={settings.contactPhone}
    >
      <LegalSection heading="Send Us a Message">
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-xs font-medium text-indigo-900">
          <MessageSquareText className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
          <span>
            This form is the <strong>official way</strong> to reach our support team for payment
            issues, refunds, technical help, results, or data requests.
          </span>
        </div>

        <ContactForm />

        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-medium">
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#2B4EFF]" />
            Typical response: <strong className="text-[#0B1221]">24–48 business hours</strong>
          </span>

          {hasPhone && (
            <a
              href={`tel:${settings.contactPhone.replace(/\s+/g, "")}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 font-bold text-emerald-800 transition hover:bg-emerald-100"
            >
              <Phone className="h-3.5 w-3.5 shrink-0" />
              <span>Helpline: {settings.contactPhone}</span>
            </a>
          )}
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
              Refund &amp; Privacy Policies
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Review eligibility for duplicate payments, canceled exams, and data requests.
            </p>
          </Link>
        </div>
      </LegalSection>

      <LegalSection heading="What to Include in Your Message">
        <ul className="list-disc space-y-1.5 pl-5 text-xs sm:text-sm">
          <li>Your full name and active mobile/WhatsApp number so our team can reach you.</li>
          <li>Your unique Registration Number (for exam, payment, or result inquiries).</li>
          <li>The exam code/name and bank UTR number if submitting a refund request.</li>
          <li>A clear description of the issue or privacy request.</li>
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
          Loading contact page...
        </div>
      }
    >
      <ContactDetails />
    </Suspense>
  );
}
