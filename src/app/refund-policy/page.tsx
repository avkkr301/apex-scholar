import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Refund & Cancellation Policy",
  description:
    "Clear refund, duplicate payment, rejected screenshot, and exam cancellation policy for Apex Scholar Arena.",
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
          evaluation, permanent rank history, and scholarship prize pool administration. Once a
          student&apos;s payment is <strong>approved</strong> and the exam slot is confirmed, the fee
          is generally <strong>non-refundable</strong> except in the eligible cases listed below.
        </p>
      </LegalSection>

      <LegalSection heading="2. Eligible Refund Cases">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Exam Canceled by Admin:</strong> If an exam is permanently canceled by Apex
            Scholar Arena and not rescheduled, all approved participants receive a{" "}
            <strong>100% refund</strong> to their original UPI source.
          </li>
          <li>
            <strong>Duplicate Payment:</strong> If you accidentally pay twice for the same
            Registration Number (confirmed via two distinct bank UTRs), the duplicate amount is
            refunded in full after verification.
          </li>
          <li>
            <strong>Incorrect Extra Amount:</strong> If a verified payment exceeds the exact exam
            fee, the excess balance may be refunded upon request.
          </li>
        </ul>
      </LegalSection>

      <LegalSection heading="3. Non-Refundable Cases">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Failure to attend a live exam after approval (no-show).</li>
          <li>
            Disqualification or automatic exam termination due to anti-cheat violations (tab
            switching, AI/search usage, fullscreen exits, or forged receipts).
          </li>
          <li>Student-side internet outage, battery loss, or incompatible device during the exam.</li>
          <li>Voluntary cancellation after your seat has already been verified and approved.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="4. Rejected Screenshots">
        <p>
          If your payment screenshot is rejected because it is unclear or missing the UTR number,
          your registration is <strong>not forfeited</strong>. You may re-upload a valid screenshot
          at any time before the exam begins using your Student Dashboard or the{" "}
          <Link href="/status" className="font-semibold text-[#2B4EFF] hover:underline">
            Track / Re-upload Page
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection heading="5. Refund Timeline &amp; How to Request">
        <p>
          Eligible refund requests must be submitted within <strong>7 days</strong> of the payment
          or exam cancellation notice via our{" "}
          <Link href="/contact" className="font-semibold text-[#2B4EFF] hover:underline">
            Contact Us
          </Link>{" "}
          page form with your Registration Number, reply mobile number, and bank UTR(s). Approved
          refunds are typically processed within <strong>5–7 business days</strong> to the original
          UPI account.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
