/**
 * Optional zero-dependency email notifications via Resend REST API.
 * Set RESEND_API_KEY and EMAIL_FROM in .env / Vercel env vars to enable.
 * Silently no-ops if unconfigured so core admin workflows never fail.
 */

interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")
  );
}

export async function sendEmail({ to, subject, html }: SendEmailInput): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from || !to) return false;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to, subject, html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendPaymentApprovedEmail(params: {
  to: string;
  studentName: string;
  examTitle: string;
  regNo: string;
  examDate: string;
}) {
  const appUrl = getAppUrl();
  const dateText = new Date(params.examDate).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return sendEmail({
    to: params.to,
    subject: `Approved! ${params.examTitle} (${params.regNo})`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #e2e8f0;border-radius:16px;padding:28px;color:#0B1221">
      <h2 style="margin:0 0 8px;color:#059669">Payment Approved — Seat Confirmed!</h2>
      <p>Hi <strong>${escapeHtml(params.studentName)}</strong>,</p>
      <p>Your payment screenshot for <strong>${escapeHtml(params.examTitle)}</strong> has been verified and approved.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin:18px 0">
        <p style="margin:4px 0"><strong>Registration No.:</strong> ${escapeHtml(params.regNo)}</p>
        <p style="margin:4px 0"><strong>Exam Date:</strong> ${escapeHtml(dateText)}</p>
      </div>
      <a href="${appUrl}/dashboard" style="display:inline-block;background:#2B4EFF;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:bold">Open Student Dashboard</a>
    </div>`,
  });
}

export async function sendPaymentRejectedEmail(params: {
  to: string;
  studentName: string;
  examTitle: string;
  regNo: string;
  reason: string;
}) {
  const appUrl = getAppUrl();
  return sendEmail({
    to: params.to,
    subject: `Action Required: Re-upload payment proof for ${params.examTitle}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #e2e8f0;border-radius:16px;padding:28px;color:#0B1221">
      <h2 style="margin:0 0 8px;color:#dc2626">Payment Proof Needs Re-upload</h2>
      <p>Hi <strong>${escapeHtml(params.studentName)}</strong>,</p>
      <p>Your uploaded screenshot for <strong>${escapeHtml(params.examTitle)}</strong> (${escapeHtml(params.regNo)}) could not be verified.</p>
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:14px;margin:18px 0;color:#991b1b">
        <strong>Admin Note:</strong> ${escapeHtml(params.reason)}
      </div>
      <p>Please re-upload a clear screenshot showing the amount and UTR/Transaction ID.</p>
      <a href="${appUrl}/status" style="display:inline-block;background:#dc2626;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:bold">Re-upload Screenshot</a>
    </div>`,
  });
}

export async function sendResultPublishedEmail(params: {
  to: string;
  studentName: string;
  examTitle: string;
  regNo: string;
  rank: number;
  totalParticipants: number;
  score: number;
  totalMarks: number;
  accuracy: number;
}) {
  const appUrl = getAppUrl();
  return sendEmail({
    to: params.to,
    subject: `Results Published: Rank #${params.rank} in ${params.examTitle}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #e2e8f0;border-radius:16px;padding:28px;color:#0B1221">
      <h2 style="margin:0 0 8px;color:#d97706">${params.rank === 1 ? "Congratulations, Rank #1 Topper! " : ""}Official Result Published</h2>
      <p>Hi <strong>${escapeHtml(params.studentName)}</strong>,</p>
      <p>Results for <strong>${escapeHtml(params.examTitle)}</strong> (${escapeHtml(params.regNo)}) are now live.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin:18px 0">
        <p style="margin:4px 0"><strong>Rank:</strong> #${params.rank} / ${params.totalParticipants}</p>
        <p style="margin:4px 0"><strong>Score:</strong> ${params.score} / ${params.totalMarks}</p>
        <p style="margin:4px 0"><strong>Accuracy:</strong> ${params.accuracy}%</p>
      </div>
      <a href="${appUrl}/dashboard?tab=history" style="display:inline-block;background:#0B1221;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:bold">View Scorecard &amp; Certificate</a>
    </div>`,
  });
}
