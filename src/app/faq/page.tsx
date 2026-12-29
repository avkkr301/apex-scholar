import type { Metadata } from "next";
import Link from "next/link";
import { FaqAccordion, type FaqItem } from "@/components/FaqAccordion";
import { LegalPageShell, LegalSection } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Frequently Asked Questions (FAQ)",
  description:
    "Answers about exam registration, UPI payment verification, wallet top-ups, partial split checkout, redemptions, anti-cheat rules, results, certificates, and support.",
  path: "/faq",
});

const FAQ_ITEMS: FaqItem[] = [
  {
    category: "Registration",
    question: "Who is eligible to participate in Apex Scholar Arena exams?",
    answer:
      "Any college or university student (undergraduate or postgraduate across B.Tech, BCA, B.Sc, BBA, B.Com, M.Tech, MCA, MBA, Diploma, and general streams) with accurate profile details matching a valid college ID can register and compete.",
  },
  {
    category: "Registration",
    question: "Why do I need to complete my student profile before applying for an exam?",
    answer:
      "Your academic profile (college, course, branch, roll number, and mobile) is used to print verified merit certificates, confirm eligibility, and prevent duplicate or fake accounts. You can update your profile anytime from your Student Dashboard.",
  },
  {
    category: "Payments",
    question: "How do I pay the exam entry fee and confirm my seat?",
    answer:
      "After selecting an exam, scan the displayed official UPI QR code using Google Pay, PhonePe, Paytm, BHIM, or any UPI app. Once paid, confirm payment and upload a clear screenshot showing the amount and 12-digit UTR/Transaction ID. Your seat is unlocked as soon as an admin approves the proof.",
  },
  {
    category: "Payments",
    question: "I closed the page before uploading my screenshot — or my proof was rejected. What now?",
    answer:
      "Your registration is safely saved! Open your Student Dashboard or visit the Track / Re-upload page (/status), enter your Registration No. and registered mobile/email, and upload a fresh, clear screenshot anytime before the exam starts.",
  },
  {
    category: "Payments",
    question: "How long does payment verification take?",
    answer:
      "Most screenshots are verified within a few hours during active registration windows. Check your Student Dashboard spotlight card to see whether your exam is Pending Verification, Confirmed (with live countdown), or Needs Re-upload.",
  },
  {
    category: "Wallet & Redemptions",
    question: "How does the platform Wallet work and how do I add balance?",
    answer:
      "Inside your Student Dashboard → My Wallet, you can add balance by choosing an amount, scanning the official UPI QR code, and uploading your payment screenshot. Once verified and approved by an admin, the amount is credited to your wallet ledger. The wallet is a closed-loop platform ledger (not a bank account) and earns no interest.",
  },
  {
    category: "Wallet & Redemptions",
    question: "Can I pay an exam fee using my Wallet — even if I only have a partial balance?",
    answer:
      "Yes! If your wallet balance covers the full exam fee, you enroll instantly with zero QR or screenshot upload. If you have a smaller balance, you can apply your available wallet balance first and pay only the exact remaining amount via UPI QR + screenshot proof. You can also remove a partial split before uploading proof to refund the wallet portion immediately.",
  },
  {
    category: "Wallet & Redemptions",
    question: "How do wallet redemptions work and when is my balance deducted?",
    answer:
      "Submit a redemption request inside your Wallet tab with your valid, self-owned UPI ID. While pending, the amount is reserved on hold and is automatically deducted only after an admin approves and processes the transfer. If a request is rejected, zero amount is deducted and it stays available in your wallet.",
  },
  {
    category: "Wallet & Redemptions",
    question: "What happens if my split-payment screenshot is rejected for being blurry?",
    answer:
      "Your applied wallet split stays active by default so you only need to re-upload a clear screenshot for the remaining UPI amount. If a registration is invalid or canceled, an admin can also refund the wallet portion back into your wallet ledger.",
  },
  {
    category: "Exams & Anti-Cheat",
    question: "Can I use AI tools, Google Search, or switch tabs during a live exam?",
    answer:
      "No. To keep every assessment fair for honest learners, all exams run in mandatory Fullscreen Mode with tab-switch detection, focus-loss strikes, shortcut blocking, randomized option order, and student watermarks. Exceeding the allowed violation strikes automatically submits your exam.",
  },
  {
    category: "Exams & Anti-Cheat",
    question: "What happens if my internet disconnects briefly during an exam?",
    answer:
      "Your selected answers are cached locally in your browser in real time and automatically synced back to the server as soon as your connection returns. The exam timer remains server-enforced so no extra unfair time is added.",
  },
  {
    category: "Exams & Anti-Cheat",
    question: "Can I practice the exam interface before paying for a real contest?",
    answer:
      "Yes! Try the completely free Practice Mock (/practice) to test fullscreen lock, the question palette, scratchpad calculator, and timer with zero risk and no payment required.",
  },
  {
    category: "Results & Certificates",
    question: "How are ranks and ties decided?",
    answer:
      "Scores are auto-graded against the official answer key (including negative marking if specified for that exam). Rankings are ordered by: (1) Higher Score, (2) Faster Completion Time, and (3) Fewer Integrity Violations.",
  },
  {
    category: "Results & Certificates",
    question: "Do I keep access to my scorecard, answer key, and certificate?",
    answer:
      "Yes. Once results are published, every participant keeps permanent access to their rank, accuracy breakdown, question-by-question answer review, explanations, and a printable Merit Certificate right inside the Student Dashboard.",
  },
  {
    category: "Results & Certificates",
    question: "How are official results and eligible merit grants verified?",
    answer:
      "After an exam finishes, administrators audit proctoring logs and verify student academic identity before finalizing official rankings and crediting any eligible exam-specific merit grants to the student's wallet.",
  },
  {
    category: "Support",
    question: "How do I contact support or read the admin's reply?",
    answer:
      "Submit your question on our Contact Us page (/contact) — it saves directly to our admin inbox and gives you a Reference ID (SUP-YYYY-...). Return to /contact → Track Ticket & Reply anytime (or sign in) to read the official admin reply directly on the site.",
  },
];

export default function FaqPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <LegalPageShell
      title="Frequently Asked Questions"
      subtitle="Everything college students need to know about registration, UPI verification, anti-cheat rules, rankings, certificates, and support."
      activePath="/faq"
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <LegalSection heading="Browse Answers by Topic">
        <FaqAccordion items={FAQ_ITEMS} />
      </LegalSection>

      <LegalSection heading="Still Have a Question?">
        <p>
          If your question wasn&apos;t answered above, submit a ticket through our{" "}
          <Link href="/contact" className="font-bold text-[#2B4EFF] hover:underline">
            Contact Us Form
          </Link>{" "}
          and include your Registration Number if it&apos;s about a specific exam or payment.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/contact"
            className="rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1E38CC]"
          >
            Submit Support Ticket
          </Link>
          <Link
            href="/guides"
            className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-[#0B1221] hover:bg-slate-50"
          >
            Read Exam Prep Guides
          </Link>
        </div>
      </LegalSection>
    </LegalPageShell>
  );
}
