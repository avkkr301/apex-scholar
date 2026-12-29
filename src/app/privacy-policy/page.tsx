import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Privacy Policy",
  description:
    "How Apex Scholar Arena collects, uses, secures, and manages student data, wallet ledger records, payment proofs, cookies, and advertising disclosures.",
  path: "/privacy-policy",
});

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      subtitle="We respect your privacy and explain clearly how student information, exam records, cookies, and advertising technologies are used."
      activePath="/privacy-policy"
    >
      <LegalSection heading="1. Overview">
        <p>
          This Privacy Policy applies to <strong>Apex Scholar Arena</strong> (&ldquo;we&rdquo;,
          &ldquo;our&rdquo;, &ldquo;us&rdquo;). By creating an account, registering for a
          competitive examination, or browsing our website, you agree to the practices described in
          this policy.
        </p>
      </LegalSection>

      <LegalSection heading="2. Information We Collect">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Account &amp; Academic Profile:</strong> Full name, email address, mobile
            number, date of birth, gender, college/university name, course/degree, branch/stream,
            current year/semester, college roll number, city, and state.
          </li>
          <li>
            <strong>Exam Registration &amp; Payment Verification:</strong> Unique registration
            number, selected exam, fee amount, promo code applied, optional UTR/transaction reference
            ID, and uploaded UPI payment screenshot (stored in private, access-controlled cloud
            storage visible only to you and authorized administrators).
          </li>
          <li>
            <strong>Platform Wallet, Top-Ups &amp; Redemption Data:</strong> Wallet ledger entries
            (credits, top-ups, merit grants, exam fee debits, split-payment deductions, refunds, and
            redemptions), top-up request numbers and payment screenshots, payout UTR/reference IDs,
            and — solely when you submit a redemption request — your <strong>UPI ID</strong> and
            optional account holder name. Redemption UPI IDs are strictly private, never displayed
            publicly, and used solely for processing and auditing your requested payout.
          </li>
          <li>
            <strong>Support Tickets &amp; In-App Notifications:</strong> Messages, reference ticket
            IDs, optional registration numbers, and admin replies submitted via our Contact Us form.
            We do not operate public email support; important alerts (seat approvals, rejections,
            result publishing, wallet credits, and redemption updates) are delivered via the
            in-app Notification Bell inside your Student Dashboard.
          </li>
          <li>
            <strong>Exam Performance &amp; Integrity Logs:</strong> Selected answers, scores,
            rankings, submission timestamps, and browser-level proctoring logs (such as fullscreen
            exits, tab switches, or blocked shortcuts) recorded solely to ensure fair competition.
          </li>
          <li>
            <strong>Technical &amp; Usage Data:</strong> Browser type, device type, approximate
            location, pages visited, and session cookies necessary to keep you signed in securely.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="3. How We Use Your Information">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>To register your account, verify exam fee and wallet top-up payments, and unlock approved exams.</li>
          <li>To maintain your closed-loop wallet ledger, process full or partial split exam payments, issue eligible refunds, and review redemption requests.</li>
          <li>To generate exam rankings, permanent scorecards, answer keys, and merit certificates.</li>
          <li>To detect cheating, duplicate UTRs, forged screenshots, multiple accounts, or policy violations.</li>
          <li>To display important dashboard notifications regarding payment approval, rejections, wallet updates, schedules, and results.</li>
          <li>To improve site speed, security, and overall student experience.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="4. Cookies &amp; Session Storage">
        <p>
          We use secure <strong>HTTP-only session cookies</strong> to authenticate students and
          administrators, plus local browser storage (<code>localStorage</code>) during active exams
          to preserve offline answer backups and rough scratchpad notes. You can manage or disable
          cookies in your browser settings, though disabling essential cookies may prevent login and
          exam features from functioning properly.
        </p>
      </LegalSection>

      <LegalSection heading="5. Google AdSense &amp; Third-Party Advertising">
        <p>
          We may display advertisements served by <strong>Google AdSense</strong> and other
          third-party advertising partners on public pages of our website (never inside active live
          exam sessions).
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Third-party vendors, including Google, use cookies (such as the{" "}
            <strong>DoubleClick / DART cookie</strong>) to serve ads based on a user&apos;s prior
            visits to this website or other websites on the internet.
          </li>
          <li>
            Google&apos;s use of advertising cookies enables it and its partners to serve relevant
            ads to users based on their visit to our site and/or other sites online.
          </li>
          <li>
            Users may opt out of personalized advertising by visiting{" "}
            <a
              href="https://adssettings.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#2B4EFF] hover:underline"
            >
              Google Ads Settings
            </a>
            . Alternatively, you can opt out of a third-party vendor&apos;s use of cookies for
            personalized advertising at{" "}
            <a
              href="https://www.aboutads.info/choices/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#2B4EFF] hover:underline"
            >
              www.aboutads.info/choices
            </a>
            .
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="6. Data Security &amp; Storage">
        <p>
          We use <strong>Supabase</strong> (PostgreSQL with Row Level Security, encrypted HTTPS
          connections, hashed authentication credentials, and private storage buckets for payment
          screenshots) to protect your personal data. Exam answer keys remain strictly server-side
          and inaccessible to students during active exams. We never sell or rent your personal
          information to third parties.
        </p>
      </LegalSection>

      <LegalSection heading="7. Data Retention &amp; Your Rights">
        <p>
          Exam results, ranks, and answer reviews remain stored so participating students can access
          their verified history permanently. <strong>Financial, wallet ledger, top-up proof, and
          redemption audit records</strong> may be retained for statutory accounting, tax compliance,
          dispute resolution, and anti-fraud prevention even after profile changes or account
          deactivation. You may update your academic profile anytime inside your Student Dashboard.
          To request account or eligible personal data deletion, please submit a ticket via our{" "}
          <Link href="/contact" className="font-semibold text-[#2B4EFF] hover:underline">
            Contact Us
          </Link>{" "}
          page (we do not offer email support).
        </p>
      </LegalSection>

      <LegalSection heading="8. Policy for Minors">
        <p>
          Our platform is designed for college and undergraduate/postgraduate students aged 16 and
          above. We do not knowingly collect personal information from children under 13. If you
          believe a minor has provided personal data without appropriate consent, please contact us
          so we can remove it promptly.
        </p>
      </LegalSection>

      <LegalSection heading="9. Changes to This Policy">
        <p>
          We may update this Privacy Policy periodically as new features or legal obligations are
          introduced. Changes take effect immediately upon posting with an updated &ldquo;Last
          updated&rdquo; date above.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
