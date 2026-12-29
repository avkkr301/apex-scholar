import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Disclaimer",
  description:
    "Important disclaimer regarding competitive exams, educational content, advertisements, and external links on Apex Scholar Arena.",
  path: "/disclaimer",
});

export default function DisclaimerPage() {
  return (
    <LegalPageShell
      title="Disclaimer"
      subtitle="General information about our competitive exams, educational content, third-party links, and advertisements."
      activePath="/disclaimer"
    >
      <LegalSection heading="1. Educational &amp; Skill-Based Purpose">
        <p>
          <strong>Apex Scholar Arena</strong> is an independent online skill-based mock examination
          and academic benchmarking platform for college students. Participation is purely for
          learning and self-assessment — not gambling, betting, or guaranteed income. Scores, ranks,
          and certificates reflect performance solely within our organized assessments and do not
          guarantee university admission, government qualification, or employment placement.
        </p>
      </LegalSection>

      <LegalSection heading="2. Accuracy of Information &amp; Answer Keys">
        <p>
          We make every reasonable effort to keep exam schedules, syllabi, questions, official
          answer keys, and explanations accurate and up to date. However, Apex Scholar Arena makes
          no warranties of completeness or error-free accuracy. If an error in a question is
          identified, administrators reserve the right to update the question, exclude it from
          scoring, or broadcast a live clarification during the exam.
        </p>
      </LegalSection>

      <LegalSection heading="3. Platform Wallet &amp; Financial Disclaimer">
        <p>
          The authenticated Student Dashboard wallet is a <strong>closed-loop internal credit
          ledger</strong> used only for exam registrations, verified top-ups, and approved
          redemption requests on Apex Scholar Arena. It is <strong>not</strong> a bank account,
          investment product, deposit scheme, or regulated Prepaid Payment Instrument (PPI), and
          carries no interest. Users are responsible for supplying accurate UPI IDs for redemptions
          and complying with any applicable personal tax obligations.
        </p>
      </LegalSection>

      <LegalSection heading="4. External Links &amp; Payment Apps">
        <p>
          Our website may contain links to external sites or references to third-party payment apps
          (such as Google Pay, PhonePe, Paytm, and BHIM). We do not control the availability,
          security policies, transfer delays, or terms of third-party websites or banking
          applications.
        </p>
      </LegalSection>

      <LegalSection heading="5. Advertising Disclosure">
        <p>
          To help support free practice quizzes and platform infrastructure, third-party
          advertisements (including Google AdSense) may appear on informational pages. Sponsored
          advertisements do not constitute an endorsement by Apex Scholar Arena. Advertisements are
          never displayed inside active proctored exam sessions.
        </p>
      </LegalSection>

      <LegalSection heading="6. Contact">
        <p>
          If you have any questions about this disclaimer, please reach out through our{" "}
          <Link href="/contact" className="font-semibold text-[#2B4EFF] hover:underline">
            Contact Us
          </Link>{" "}
          ticket form (no email support).
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
