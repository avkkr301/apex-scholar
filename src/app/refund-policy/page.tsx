import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Refund & Cancellation Policy",
  description:
    "Clear refund, duplicate payment, wallet top-up, partial split payment, redemption, rejected screenshot, and exam cancellation policy for Apex Scholar Arena.",
  path: "/refund-policy",
});

export default function RefundPolicyPage() {
  return (
    <LegalPageShell
      title="Refund & Cancellation Policy"
      subtitle="Transparent rules covering exam registration fees, duplicate payments, rejected screenshots, and rescheduled or canceled exams."
      activePath="/refund-policy"
    >
      <LegalSection heading="1. Standard Registration Fees">
        <p>
          Exam registration fees cover proctored exam hosting, question authoring, automated
          evaluation, permanent rank history, certificate issuance, and platform administration.
          Once a student&apos;s payment (via UPI QR, full wallet balance, or split wallet + UPI) is{" "}
          <strong>approved</strong> and the exam slot is confirmed, the fee is generally{" "}
          <strong>non-refundable</strong> except in the eligible cases listed below.
        </p>
      </LegalSection>

      <LegalSection heading="2. Eligible Refund Cases">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Exam Canceled by Admin:</strong> If an exam is permanently canceled by Apex
            Scholar Arena and not rescheduled, all approved participants receive a{" "}
            <strong>100% refund</strong> to their platform wallet or original UPI source.
          </li>
          <li>
            <strong>Duplicate Payment:</strong> If you accidentally pay twice for the same
            Registration Number or Wallet Top-Up Request (confirmed via two distinct bank UTRs), the
            duplicate amount is refunded or credited in full after verification.
          </li>
          <li>
            <strong>Incorrect Extra Amount:</strong> If a verified payment exceeds the exact exam
            fee or requested top-up amount, the excess balance may be refunded or credited to your
            wallet upon verification.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="3. Wallet Top-Ups, Split Payments &amp; Redemptions">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Unapproved / Rejected Top-Up Proofs:</strong> If a wallet top-up screenshot is
            rejected for being blurry, cropped, or missing the UTR, no balance is added and you may
            re-upload a clear screenshot anytime. If funds were genuinely deducted from your bank
            and did not settle in our account, please contact your bank or submit a Contact Us
            ticket with your bank UTR.
          </li>
          <li>
            <strong>Partial Wallet Split Payments:</strong> When you apply part of your wallet
            balance toward an exam fee and pay the remainder via UPI QR, the wallet portion is
            immediately reserved in the ledger. You may click <em>Remove Wallet Split</em> before
            submitting proof to return that amount immediately to your wallet.
          </li>
          <li>
            <strong>Rejected Split-Payment Screenshots:</strong> If a remaining-amount UPI
            screenshot is rejected simply because it is blurry, your wallet split stays active so
            you only need to re-upload the clear remaining-amount screenshot. For invalid/canceled
            registrations, administrators may optionally refund the wallet split back into your
            wallet ledger.
          </li>
          <li>
            <strong>Redemption Requests:</strong> Rejected redemption requests deduct{" "}
            <strong>zero</strong> amount — your balance stays available in your wallet. Approved
            redemptions that have already been transferred to the UPI ID you supplied are{" "}
            <strong>final and non-reversible</strong>.
          </li>
          <li>
            <strong>Promo Codes:</strong> Discount values from promo codes have no cash value and
            cannot be refunded or credited to a wallet upon cancellation.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="4. Non-Refundable Cases">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Failure to attend a live exam after approval (no-show).</li>
          <li>
            Disqualification or automatic exam termination due to anti-cheat violations (tab
            switching, AI/search usage, fullscreen exits, multiple accounts, or forged receipts).
          </li>
          <li>Student-side internet outage, battery loss, or incompatible device during the exam.</li>
          <li>Voluntary cancellation after your seat has already been verified and approved.</li>
          <li>Payouts sent to an incorrect UPI ID submitted by the user during redemption.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="5. Rejected Screenshots">
        <p>
          If your exam or wallet top-up screenshot is rejected because it is unclear or missing the
          UTR number, your request is <strong>not forfeited</strong>. You may re-upload a valid
          screenshot (or pay using available wallet balance for exams) anytime inside your Student
          Dashboard or, for exams, on the{" "}
          <Link href="/status" className="font-semibold text-[#2B4EFF] hover:underline">
            Track / Re-upload Page
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection heading="6. Refund Timeline &amp; How to Request">
        <p>
          Eligible refund or wallet-dispute requests must be submitted within{" "}
          <strong>7 days</strong> of the payment, rejection, or cancellation notice via our{" "}
          <Link href="/contact" className="font-semibold text-[#2B4EFF] hover:underline">
            Contact Us
          </Link>{" "}
          page form (no email support) with your Registration/Request Number, reply mobile number,
          and bank UTR(s). Approved refunds are typically processed within{" "}
          <strong>5–7 business days</strong> to your wallet or original UPI account.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
