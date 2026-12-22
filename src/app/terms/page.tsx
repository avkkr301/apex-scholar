import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Terms & Conditions",
  description:
    "Official rules, eligibility, exam integrity, prize distribution terms, and conditions of using Apex Scholar Arena.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPageShell
      title="Terms & Conditions"
      subtitle="Please read these terms carefully before registering, paying exam fees, or participating in any competitive examination."
      activePath="/terms"
    >
      <LegalSection heading="1. Acceptance of Terms">
        <p>
          By accessing or using <strong>Apex Scholar Arena</strong>, you agree to be bound by these
          Terms &amp; Conditions, our{" "}
          <Link href="/privacy-policy" className="font-semibold text-[#2B4EFF] hover:underline">
            Privacy Policy
          </Link>
          , and our{" "}
          <Link href="/refund-policy" className="font-semibold text-[#2B4EFF] hover:underline">
            Refund Policy
          </Link>
          . If you do not agree, please discontinue use of the platform.
        </p>
      </LegalSection>

      <LegalSection heading="2. Eligibility &amp; Account Accuracy">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Exams are open to college/university students (or recent graduates as listed per exam)
            who provide accurate, verifiable personal and academic details.
          </li>
          <li>
            One individual may maintain only one account. Creating multiple or fraudulent accounts
            will result in immediate disqualification and permanent suspension.
          </li>
          <li>
            You are responsible for keeping your login credentials confidential and ensuring all
            profile information matches your valid college ID card for prize verification.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="3. Registration &amp; UPI Payment Verification">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Submitting a registration generates a unique Registration Number (e.g.,{" "}
            <code>EXM-2026-0001</code>). Seats are confirmed <strong>only after</strong> a valid
            UPI payment screenshot is uploaded and approved by an administrator.
          </li>
          <li>
            If a screenshot is blurry, cropped, or mismatches the required fee amount, the
            administrator may reject it with a reason and invite you to re-upload a clear receipt.
          </li>
          <li>
            Uploading forged, edited, or reused payment screenshots is strictly prohibited and
            results in immediate disqualification without refund.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="4. Exam Integrity &amp; Anti-Cheat Policy">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Use of AI assistants (ChatGPT, Gemini, Copilot, etc.), search engines, external notes,
            screen-sharing, or assistance from another person is strictly forbidden.
          </li>
          <li>
            Exams run in mandatory Fullscreen Mode with server-synced timers, tab-switch/focus-loss
            monitoring, disabled clipboard/context-menu shortcuts, and watermarked session displays.
          </li>
          <li>
            Exceeding the maximum allowed violation strikes automatically terminates and submits
            your exam. Administrators reserve the right to audit violation logs and disqualify
            suspicious attempts before finalizing prizes.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="5. Results, Rankings &amp; Cash Prize Terms">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Scores are computed automatically against the official answer key, applying negative
            marking if specified for that exam.
          </li>
          <li>
            Rankings are ordered deterministically by: <strong>(1) Higher Score</strong>,{" "}
            <strong>(2) Faster Completion Time</strong>, and{" "}
            <strong>(3) Fewer Integrity Violations</strong>.
          </li>
          <li>
            Topper cash prizes (such as ₹10,000 per eligible exam as advertised) are disbursed
            after identity/college verification and anti-cheat audit clearance. The administrator&apos;s
            decision on final verified results is binding.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="6. Intellectual Property">
        <p>
          All exam questions, answer keys, explanations, branding, designs, and software on Apex
          Scholar Arena are our intellectual property. Copying, screenshotting, recording, or
          redistributing exam content publicly without written permission is strictly prohibited.
        </p>
      </LegalSection>

      <LegalSection heading="7. Platform Availability &amp; Limitation of Liability">
        <p>
          While we design the exam arena with offline answer caching and resilient cloud hosting, we
          are not liable for student-side hardware failures, power outages, or internet disruptions.
          If a platform-wide technical issue occurs, administrators may grant extra time,
          reschedule the exam, or issue refunds per our Refund Policy.
        </p>
      </LegalSection>

      <LegalSection heading="8. Governing Law">
        <p>
          These Terms are governed by the laws of <strong>India</strong>. Any disputes arising from
          platform usage or examinations shall be subject to the exclusive jurisdiction of competent
          courts in India.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
