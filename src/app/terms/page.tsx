import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Terms & Conditions",
  description:
    "Official rules, eligibility, exam integrity, wallet ledger terms, top-ups, split payments, redemptions, and conditions of using Apex Scholar Arena.",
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
            profile information matches your valid college ID card for merit verification and any
            eligible redemption audit.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="3. Registration, Promo Codes &amp; UPI Payment Verification">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Submitting a registration generates a unique Registration Number (e.g.,{" "}
            <code>EXM-2026-0001</code>). Seats are confirmed <strong>only after</strong> a valid
            UPI payment screenshot is approved by an administrator, a valid 100% promo code is
            applied, or the full fee is paid via your available platform wallet balance.
          </li>
          <li>
            <strong>Promo Codes:</strong> Promo codes are optional, non-transferable, capped by
            usage limits/expiry dates, and may be modified or disabled anytime by administrators.
            Promo discounts carry no cash or redeemable wallet value and cannot be withdrawn.
          </li>
          <li>
            If a screenshot is blurry, cropped, missing the UTR, or mismatches the required fee
            amount, the administrator may reject it with a reason and invite you to re-upload a
            clear receipt.
          </li>
          <li>
            Uploading forged, edited, duplicate, or reused payment screenshots is strictly
            prohibited and results in immediate disqualification, account suspension, and forfeiture
            of access without refund.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="4. Platform Wallet, Top-Ups, Split Payments &amp; Redemptions">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Closed-Loop Internal Ledger (Not a Bank / Not a PPI):</strong> The Apex Scholar
            Arena Wallet is a closed-loop internal account credit ledger designed strictly for
            managing exam registrations, verified top-ups, and eligible merit grant redemptions on
            this platform. It is <strong>not</strong> a bank account, regulated Prepaid Payment
            Instrument (PPI), savings/deposit scheme, or third-party payment service. Wallet
            balances earn <strong>no interest</strong> and cannot be transferred to other users or
            external merchants.
          </li>
          <li>
            <strong>Adding Balance (Top-Ups via UPI QR):</strong> Top-up balances are credited{" "}
            <strong>only after</strong> administrators manually verify your UPI payment screenshot
            and UTR against actual bank receipt. Processing times may vary during high-traffic
            exam windows. Pending or rejected top-ups do not add to your available balance.
            Submitting fake or duplicate top-up proofs results in permanent account suspension.
          </li>
          <li>
            <strong>Full &amp; Partial Wallet Split Checkout:</strong> If your available wallet
            balance covers the full exam fee, you may enroll instantly without uploading a
            screenshot. If your balance covers only part of the fee, you may apply your available
            wallet balance (which is immediately deducted to prevent double-spending) and pay the{" "}
            <strong>exact remaining amount</strong> via UPI QR + screenshot proof. Before submitting
            proof, you may remove the partial wallet split to have the deducted amount returned to
            your wallet ledger.
          </li>
          <li>
            <strong>Redemptions &amp; Withdrawals:</strong> You may request redemption of eligible
            available wallet balance (not currently held by a pending request) by submitting a
            valid, self-owned <strong>UPI ID</strong>. Requested amounts are placed on hold while
            pending and are <strong>automatically deducted only after</strong> administrator
            approval and payout processing. If a request is rejected (for example, due to an
            invalid UPI ID or pending audit), zero amount is deducted and the balance remains
            available.
          </li>
          <li>
            <strong>Accuracy of Payout Details:</strong> You are solely responsible for entering the
            correct UPI ID and account holder name. Apex Scholar Arena is{" "}
            <strong>not liable</strong> for payouts transferred to an incorrect UPI ID provided by
            you.
          </li>
          <li>
            <strong>Taxes &amp; Compliance:</strong> Recipients are solely responsible for reporting
            and paying any applicable taxes under Indian law (including income tax) on disbursed
            merit grants. Where legally required, we may request PAN/identity verification or deduct
            applicable statutory taxes (such as TDS) before approving a payout.
          </li>
          <li>
            <strong>Audit Rights, Holds &amp; Reversals:</strong> We reserve the right to place a
            temporary hold on, adjust, reverse, or claw back any wallet credit, erroneous entry,
            duplicate credit, or payout associated with technical glitches, failed bank settlements,
            chargebacks, multiple accounts, forged screenshots, or anti-cheat violations.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="5. Exam Integrity &amp; Anti-Cheat Policy">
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
            suspicious attempts before finalizing rankings or crediting any merit grants.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="6. Skill-Based Assessments, Results &amp; Rankings">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            All assessments on Apex Scholar Arena are <strong>skill-based educational
            evaluations</strong> designed to test academic knowledge, reasoning, and speed — they
            are <strong>not</strong> gambling, betting, lotteries, or games of chance.
          </li>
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
            Any rank-based merit grants or scholarship recognitions (where explicitly announced for
            an exam) are credited to the eligible student&apos;s wallet only after official result
            publication, identity/college verification, and anti-cheat audit clearance. The
            administrator&apos;s decision on final verified results is binding.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="7. Intellectual Property">
        <p>
          All exam questions, answer keys, explanations, branding, designs, and software on Apex
          Scholar Arena are our intellectual property. Copying, screenshotting, recording, or
          redistributing exam content publicly without written permission is strictly prohibited.
        </p>
      </LegalSection>

      <LegalSection heading="8. Platform Availability &amp; Limitation of Liability">
        <p>
          While we design the exam arena with offline answer caching, atomic wallet ledgers, and
          resilient cloud hosting, we are not liable for student-side hardware failures, power
          outages, internet disruptions, or third-party bank/UPI app downtime. If a platform-wide
          technical issue occurs, administrators may grant extra time, reschedule the exam, or issue
          wallet credits/refunds per our Refund Policy. To the maximum extent permitted by law, our
          aggregate liability for any claim shall not exceed the verified fee paid by you for the
          affected exam or top-up request.
        </p>
      </LegalSection>

      <LegalSection heading="9. Support &amp; Dispute Resolution">
        <p>
          All questions, payment verifications, wallet disputes, and account requests must be
          submitted through our{" "}
          <Link href="/contact" className="font-semibold text-[#2B4EFF] hover:underline">
            Contact Us
          </Link>{" "}
          ticket form (we do not provide email support). These Terms are governed by the laws of{" "}
          <strong>India</strong>, and any unresolved disputes shall be subject to the exclusive
          jurisdiction of competent courts in India.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
