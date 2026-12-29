import { getSupabaseAdmin } from "./supabase";
import { deleteScreenshot, getSettings } from "./repo";
import { generateUpiQrDataUrl } from "./upi";
import { getUserWalletSummary } from "./wallet";
import type { CourseEnrollment, RegistrationStatus } from "./types";

type Row = Record<string, unknown>;

function roundMoney(v: number): number {
  return Math.round((Number(v) || 0) * 100) / 100;
}

export function mapCourseEnrollment(row: Row): CourseEnrollment {
  const rawStatus = String(row.status ?? "AWAITING_SCREENSHOT");
  const status: RegistrationStatus =
    rawStatus === "PENDING_APPROVAL" ||
    rawStatus === "APPROVED" ||
    rawStatus === "REJECTED"
      ? rawStatus
      : "AWAITING_SCREENSHOT";
  const pathVal = row.screenshot_path ? String(row.screenshot_path) : null;

  return {
    id: String(row.id),
    enrollmentNo: String(row.enrollment_no ?? ""),
    courseId: String(row.course_id),
    userId: String(row.user_id),
    originalFee: roundMoney(Number(row.original_fee ?? 0)),
    discountAmount: roundMoney(Number(row.discount_amount ?? 0)),
    promoCode: row.promo_code ? String(row.promo_code) : null,
    walletAmountUsed: roundMoney(Number(row.wallet_amount_used ?? 0)),
    feeAmount: roundMoney(Number(row.fee_amount ?? 0)),
    status,
    paymentConfirmed: Boolean(row.payment_confirmed),
    utrNumber: row.utr_number ? String(row.utr_number) : null,
    screenshotFilename: pathVal ? encodeURIComponent(pathVal) : null,
    screenshotOriginalName: row.screenshot_original_name
      ? String(row.screenshot_original_name)
      : null,
    screenshotUploadedAt: row.screenshot_uploaded_at
      ? String(row.screenshot_uploaded_at)
      : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export async function buildCoursePaymentQr(params: {
  enrollmentNo: string;
  amount: number;
  courseCode: string;
}): Promise<{
  upiPayeeName: string;
  amount: number;
  note: string;
  qrDataUrl: string;
}> {
  const settings = await getSettings();
  const note = `${settings.upiNotePrefix || "APEX"} ${params.courseCode} ${params.enrollmentNo}`;
  const qrDataUrl = await generateUpiQrDataUrl({
    upiId: settings.upiId,
    payeeName: settings.upiPayeeName,
    amount: roundMoney(params.amount),
    note,
  });
  return {
    upiPayeeName: settings.upiPayeeName,
    amount: roundMoney(params.amount),
    note,
    qrDataUrl,
  };
}

/** Atomically debits student wallet for a course fee or partial split payment. */
export async function debitWalletForCourse(params: {
  userId: string;
  amount: number;
  description: string;
  referenceKey: string;
}): Promise<void> {
  const amt = roundMoney(params.amount);
  if (amt <= 0) return;

  const summary = await getUserWalletSummary(params.userId);
  if (!summary.tableReady) {
    throw new Error("Wallet system is not initialized yet.");
  }
  if (summary.availableBalance < amt) {
    throw new Error(
      `Insufficient wallet balance. Available: ₹${summary.availableBalance}, Required: ₹${amt}.`
    );
  }

  const sb = getSupabaseAdmin();
  const { error } = await sb.from("wallet_transactions").insert({
    user_id: params.userId,
    type: "DEBIT",
    source: "COURSE_FEE",
    amount: amt,
    description: params.description,
    reference_key: params.referenceKey,
  });

  if (error) {
    if (error.message?.includes("wallet_transactions_source_check")) {
      throw new Error(
        "Please run the Course Fee SQL migration to allow 'COURSE_FEE' in wallet_transactions."
      );
    }
    if (error.code === "23505") {
      // Idempotent duplicate protection
      return;
    }
    throw new Error(error.message);
  }
}

/** Refunds a previously deducted wallet portion when admin rejects a split enrollment. */
export async function refundWalletForCourse(params: {
  userId: string;
  amount: number;
  description: string;
  referenceKey: string;
  adminId?: string;
}): Promise<void> {
  const amt = roundMoney(params.amount);
  if (amt <= 0) return;

  const sb = getSupabaseAdmin();
  const { error } = await sb.from("wallet_transactions").insert({
    user_id: params.userId,
    type: "CREDIT",
    source: "ADMIN_ADJUST",
    amount: amt,
    description: params.description,
    reference_key: params.referenceKey,
    created_by: params.adminId ?? null,
  });
  if (error && error.code !== "23505") {
    throw new Error(error.message);
  }
}

/** Safely deletes any previous course enrollment screenshot to keep storage free. */
export async function cleanupEnrollmentScreenshot(rawPath?: string | null): Promise<void> {
  if (!rawPath) return;
  try {
    await deleteScreenshot(rawPath);
  } catch {
    // non-fatal cleanup
  }
}
