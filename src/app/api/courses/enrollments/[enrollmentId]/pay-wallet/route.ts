import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  cleanupEnrollmentScreenshot,
  debitWalletForCourse,
  mapCourseEnrollment,
} from "@/lib/course-enrollments";
import { jsonNoStore, requireAuth } from "@/lib/auth-guards";

export async function POST(
  _req: Request,
  context: { params: Promise<{ enrollmentId: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { enrollmentId } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data: existing } = await sb
      .from("course_enrollments")
      .select("*")
      .eq("id", enrollmentId)
      .maybeSingle();

    if (!existing || existing.user_id !== session.userId) {
      return NextResponse.json({ error: "Enrollment not found." }, { status: 404 });
    }
    if (existing.status === "APPROVED") {
      return NextResponse.json({ error: "Already approved." }, { status: 409 });
    }

    const remaining = Number(existing.fee_amount ?? 0);
    if (remaining > 0) {
      await debitWalletForCourse({
        userId: session.userId,
        amount: remaining,
        description: `Course fee paid via wallet (${String(existing.enrollment_no)})`,
        referenceKey: `course-settle-${enrollmentId}-${Date.now()}`,
      });
    }

    if (existing.screenshot_path) {
      await cleanupEnrollmentScreenshot(String(existing.screenshot_path));
    }

    const { data: updated, error: updErr } = await sb
      .from("course_enrollments")
      .update({
        wallet_amount_used: Number(
          (Number(existing.wallet_amount_used ?? 0) + remaining).toFixed(2)
        ),
        fee_amount: 0,
        status: "APPROVED",
        payment_confirmed: true,
        utr_number: `WALLET-${String(existing.enrollment_no)}`,
        screenshot_path: null,
        rejection_reason: null,
        reviewed_at: new Date().toISOString(),
        reviewed_by: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", enrollmentId)
      .select("*")
      .single();

    if (updErr || !updated) throw new Error(updErr?.message ?? "Wallet payment failed.");

    return jsonNoStore({
      ok: true,
      enrollment: mapCourseEnrollment(updated as Record<string, unknown>),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to pay with wallet." },
      { status: 400 }
    );
  }
}
