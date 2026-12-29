import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  generateEnrollmentNo,
  isMissingEnrollmentsTable,
} from "@/lib/live-classes";
import {
  buildCoursePaymentQr,
  debitWalletForCourse,
  mapCourseEnrollment,
} from "@/lib/course-enrollments";
import { getUserWalletSummary } from "@/lib/wallet";
import { jsonNoStore, requireAuth } from "@/lib/auth-guards";
import {
  calculatePromoDiscount,
  claimPromoCodeUse,
  getPromoCodeByCode,
} from "@/lib/repo";

const enrollSchema = z.object({
  payWithWallet: z.boolean().optional().default(false),
  applyPartialWallet: z.boolean().optional().default(false),
  promoCode: z.string().trim().max(40).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id: courseId } = await context.params;
  const body = await req.json().catch(() => ({}));
  const parsed = enrollSchema.safeParse(body);
  const { payWithWallet, applyPartialWallet, promoCode } = parsed.success
    ? parsed.data
    : { payWithWallet: false, applyPartialWallet: false, promoCode: undefined };

  try {
    const sb = getSupabaseAdmin();
    const { data: course, error: cErr } = await sb
      .from("courses")
      .select(
        "id, code, title, fee, status, visible_to_students, registration_start_date, registration_end_date"
      )
      .eq("id", courseId)
      .maybeSingle();

    if (cErr || !course) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }
    const fee = Math.max(0, Number(course.fee ?? 0));

    // Fetch existing enrollment if any
    const { data: existingRow, error: exErr } = await sb
      .from("course_enrollments")
      .select("*")
      .eq("course_id", courseId)
      .eq("user_id", session.userId)
      .maybeSingle();

    if (isMissingEnrollmentsTable(exErr)) {
      return NextResponse.json(
        { error: "Please run the Course Fee & Enrollments SQL migration first." },
        { status: 503 }
      );
    }

    if (existingRow && existingRow.status === "APPROVED") {
      return jsonNoStore({
        enrollment: mapCourseEnrollment(existingRow as Record<string, unknown>),
        payment: null,
        alreadyEnrolled: true,
      });
    }

    let row = existingRow as Record<string, unknown> | null;
    if (!row) {
      // Enforce registration window for brand-new enrollments
      const nowMs = Date.now();
      const regStartMs = course.registration_start_date
        ? new Date(String(course.registration_start_date)).getTime()
        : NaN;
      const regEndMs = course.registration_end_date
        ? new Date(String(course.registration_end_date)).getTime()
        : NaN;

      if (!Number.isNaN(regStartMs) && nowMs < regStartMs) {
        return NextResponse.json(
          {
            error: `Registration for this course opens on ${new Date(
              regStartMs
            ).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "Asia/Kolkata",
            })}.`,
          },
          { status: 400 }
        );
      }
      if (!Number.isNaN(regEndMs) && nowMs > regEndMs) {
        return NextResponse.json(
          { error: "Registration for this course has closed." },
          { status: 400 }
        );
      }

      const enrollmentNo = generateEnrollmentNo();
      const isFree = fee <= 0;
      const { data: created, error: insErr } = await sb
        .from("course_enrollments")
        .insert({
          enrollment_no: enrollmentNo,
          course_id: courseId,
          user_id: session.userId,
          original_fee: fee,
          wallet_amount_used: 0,
          fee_amount: fee,
          status: isFree ? "APPROVED" : "AWAITING_SCREENSHOT",
          payment_confirmed: isFree,
          utr_number: isFree ? `FREE-${enrollmentNo}` : null,
          reviewed_at: isFree ? new Date().toISOString() : null,
        })
        .select("*")
        .single();

      if (isMissingEnrollmentsTable(insErr)) {
        return NextResponse.json(
          { error: "Please run the Course Fee & Enrollments SQL migration first." },
          { status: 503 }
        );
      }
      if (insErr || !created) {
        throw new Error(insErr?.message ?? "Failed to create enrollment.");
      }
      row = created as Record<string, unknown>;
    }

    let enrollment = mapCourseEnrollment(row);

    // Sync course fee if admin updated it before the student paid anything
    if (
      enrollment.status === "AWAITING_SCREENSHOT" &&
      enrollment.walletAmountUsed <= 0 &&
      !enrollment.promoCode &&
      enrollment.originalFee !== fee
    ) {
      const { data: synced } = await sb
        .from("course_enrollments")
        .update({
          original_fee: fee,
          fee_amount: fee,
          updated_at: new Date().toISOString(),
        })
        .eq("id", enrollment.id)
        .select("*")
        .single();
      if (synced) enrollment = mapCourseEnrollment(synced as Record<string, unknown>);
    }

    // Apply promo code discount on unpaid course enrollment (global promo codes)
    if (
      promoCode &&
      enrollment.status !== "APPROVED" &&
      enrollment.feeAmount > 0 &&
      !enrollment.promoCode
    ) {
      const promo = await getPromoCodeByCode(promoCode);
      if (!promo || !promo.isActive) {
        return NextResponse.json({ error: "Invalid or disabled promo code." }, { status: 400 });
      }
      if (promo.expiresAt && new Date(promo.expiresAt).getTime() <= Date.now()) {
        return NextResponse.json({ error: "This promo code has expired." }, { status: 400 });
      }
      if (promo.maxUses !== null && promo.maxUses !== undefined && promo.usedCount >= promo.maxUses) {
        return NextResponse.json({ error: "Promo code usage limit reached." }, { status: 400 });
      }
      if (promo.examId) {
        return NextResponse.json(
          { error: "This promo code is for a specific exam only, not courses." },
          { status: 400 }
        );
      }
      const claimed = await claimPromoCodeUse(promo);
      if (!claimed) {
        return NextResponse.json({ error: "Promo code could not be claimed. Limit may be reached." }, { status: 400 });
      }
      const calc = calculatePromoDiscount(enrollment.feeAmount, promo.discountPercent);
      const { data: discounted, error: dErr } = await sb
        .from("course_enrollments")
        .update({
          promo_code: promo.code,
          discount_amount: calc.discountAmount,
          fee_amount: calc.finalFee,
          status: calc.isFree ? "APPROVED" : enrollment.status,
          payment_confirmed: calc.isFree ? true : enrollment.paymentConfirmed,
          utr_number: calc.isFree ? `PROMO-${promo.code}` : enrollment.utrNumber,
          reviewed_at: calc.isFree ? new Date().toISOString() : enrollment.reviewedAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", enrollment.id)
        .select("*")
        .single();
      if (!dErr && discounted) {
        enrollment = mapCourseEnrollment(discounted as Record<string, unknown>);
      }
    }

    // Handle FREE course immediately
    if (enrollment.feeAmount <= 0 && enrollment.status !== "APPROVED") {
      const { data: upd } = await sb
        .from("course_enrollments")
        .update({
          status: "APPROVED",
          payment_confirmed: true,
          utr_number: enrollment.utrNumber || `FREE-${enrollment.enrollmentNo}`,
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", enrollment.id)
        .select("*")
        .single();
      if (upd) enrollment = mapCourseEnrollment(upd as Record<string, unknown>);
    }

    // Load wallet balance for full/partial wallet option
    let walletAvailableBalance = 0;
    try {
      const w = await getUserWalletSummary(session.userId);
      walletAvailableBalance = w.tableReady ? w.availableBalance : 0;
    } catch {
      walletAvailableBalance = 0;
    }

    // Full wallet checkout -> instant APPROVED!
    if (
      payWithWallet &&
      enrollment.status !== "APPROVED" &&
      enrollment.feeAmount > 0
    ) {
      await debitWalletForCourse({
        userId: session.userId,
        amount: enrollment.feeAmount,
        description: `Course fee paid via wallet: ${String(course.title)} (${enrollment.enrollmentNo})`,
        referenceKey: `course-full-${enrollment.id}-rem-${enrollment.feeAmount}`,
      });
      const newWalletUsed = Number(
        (enrollment.walletAmountUsed + enrollment.feeAmount).toFixed(2)
      );
      const { data: paidRow, error: payErr } = await sb
        .from("course_enrollments")
        .update({
          wallet_amount_used: newWalletUsed,
          fee_amount: 0,
          status: "APPROVED",
          payment_confirmed: true,
          utr_number: `WALLET-${enrollment.enrollmentNo}`,
          rejection_reason: null,
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", enrollment.id)
        .select("*")
        .single();
      if (payErr || !paidRow) throw new Error(payErr?.message ?? "Wallet payment failed.");
      enrollment = mapCourseEnrollment(paidRow as Record<string, unknown>);
      walletAvailableBalance = Math.max(
        0,
        Number((walletAvailableBalance - (newWalletUsed - (Number(row.wallet_amount_used ?? 0)))).toFixed(2))
      );
    } else if (
      applyPartialWallet &&
      enrollment.status !== "APPROVED" &&
      enrollment.feeAmount > 0 &&
      walletAvailableBalance > 0
    ) {
      const useAmt = Number(
        Math.min(walletAvailableBalance, enrollment.feeAmount).toFixed(2)
      );
      if (useAmt > 0) {
        await debitWalletForCourse({
          userId: session.userId,
          amount: useAmt,
          description: `Partial wallet payment for course: ${String(course.title)} (${enrollment.enrollmentNo})`,
          referenceKey: `course-part-${enrollment.id}-used-${enrollment.walletAmountUsed}-${useAmt}`,
        });
        const remaining = Number(Math.max(0, enrollment.feeAmount - useAmt).toFixed(2));
        const newWalletUsed = Number((enrollment.walletAmountUsed + useAmt).toFixed(2));
        const isFullyCovered = remaining <= 0;
        const { data: splitRow, error: splitErr } = await sb
          .from("course_enrollments")
          .update({
            wallet_amount_used: newWalletUsed,
            fee_amount: remaining,
            status: isFullyCovered ? "APPROVED" : enrollment.status,
            payment_confirmed: isFullyCovered ? true : enrollment.paymentConfirmed,
            utr_number: isFullyCovered
              ? `WALLET-${enrollment.enrollmentNo}`
              : enrollment.utrNumber,
            reviewed_at: isFullyCovered ? new Date().toISOString() : enrollment.reviewedAt,
            updated_at: new Date().toISOString(),
          })
          .eq("id", enrollment.id)
          .select("*")
          .single();
        if (splitErr || !splitRow) throw new Error(splitErr?.message ?? "Wallet split failed.");
        enrollment = mapCourseEnrollment(splitRow as Record<string, unknown>);
        walletAvailableBalance = Math.max(
          0,
          Number((walletAvailableBalance - useAmt).toFixed(2))
        );
      }
    }

    const payment =
      enrollment.status !== "APPROVED" && enrollment.feeAmount > 0
        ? await buildCoursePaymentQr({
            enrollmentNo: enrollment.enrollmentNo,
            amount: enrollment.feeAmount,
            courseCode: String(course.code ?? "CRS"),
          })
        : null;

    return jsonNoStore({
      enrollment,
      payment,
      walletAvailableBalance,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to enroll in course." },
      { status: 500 }
    );
  }
}
