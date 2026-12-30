import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  cleanupEnrollmentScreenshot,
  mapCourseEnrollment,
  refundWalletForCourse,
} from "@/lib/course-enrollments";
import { creditReferralBonusIfEligible } from "@/lib/referrals";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const patchSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  rejectionReason: z.string().trim().max(400).optional().default(""),
  refundWallet: z.boolean().optional().default(false),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  try {
    const sb = getSupabaseAdmin();
    const { data: existing } = await sb
      .from("course_enrollments")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Enrollment not found." }, { status: 404 });
    }

    const patch: Record<string, unknown> = {
      status: d.status,
      rejection_reason: d.status === "REJECTED" ? d.rejectionReason || "Payment proof rejected. Please re-upload a clear receipt." : null,
      reviewed_at: new Date().toISOString(),
      reviewed_by: session.userId,
      updated_at: new Date().toISOString(),
    };

    // Optional wallet refund on rejection (atomic reset FIRST prevents double-refunds!)
    let refundAmountToCredit = 0;
    const walletUsed = Number(existing.wallet_amount_used ?? 0);
    if (d.status === "REJECTED" && d.refundWallet && walletUsed > 0) {
      patch.wallet_amount_used = 0;
      patch.fee_amount = Number(existing.original_fee ?? Number(existing.fee_amount ?? 0) + walletUsed);
      refundAmountToCredit = walletUsed;
    }

    // Auto-delete payment screenshot after review to keep Supabase Storage free!
    if (existing.screenshot_path) {
      await cleanupEnrollmentScreenshot(String(existing.screenshot_path));
      patch.screenshot_path = null;
    }

    const updateQuery = sb
      .from("course_enrollments")
      .update(patch)
      .eq("id", id);
    const { data: updated, error: updErr } = await (
      refundAmountToCredit > 0
        ? updateQuery.eq("wallet_amount_used", walletUsed)
        : updateQuery
    )
      .select("*")
      .single();

    if (updErr || !updated) {
      throw new Error(
        refundAmountToCredit > 0
          ? "Enrollment was already updated/refunded. Please refresh."
          : updErr?.message ?? "Failed to update enrollment."
      );
    }

    if (refundAmountToCredit > 0) {
      await refundWalletForCourse({
        userId: String(existing.user_id),
        amount: refundAmountToCredit,
        description: `Refunded wallet portion for rejected course enrollment (${String(existing.enrollment_no)})`,
        referenceKey: `course-refund-${id}-amt-${refundAmountToCredit}-${String(existing.reviewed_at ?? "init")}`,
        adminId: session.userId,
      });
    }

    let referralCredited = false;
    if (d.status === "APPROVED") {
      referralCredited = await creditReferralBonusIfEligible({
        refereeId: String(existing.user_id),
        reason: `Course Enrollment ${String(existing.enrollment_no)}`,
      });
    }

    return jsonNoStore({
      ok: true,
      referralCredited,
      enrollment: mapCourseEnrollment(updated as Record<string, unknown>),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review enrollment." },
      { status: 500 }
    );
  }
}
