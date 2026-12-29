import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getExamById, getRegistrationById } from "@/lib/repo";
import { debitWalletForExam } from "@/lib/wallet";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  try {
    const reg = await getRegistrationById(id);
    if (!reg || reg.userId !== session.userId) {
      return NextResponse.json({ error: "Registration not found." }, { status: 404 });
    }
    if (reg.status === "APPROVED") {
      return NextResponse.json(
        { error: "This registration is already approved." },
        { status: 409 }
      );
    }
    if (reg.status === "PENDING_APPROVAL") {
      return NextResponse.json(
        { error: "Your uploaded screenshot is currently pending admin review." },
        { status: 409 }
      );
    }

    const exam = await getExamById(reg.examId);
    if (!exam) {
      return NextResponse.json({ error: "Exam not found." }, { status: 404 });
    }

    const sb = getSupabaseAdmin();
    const now = new Date().toISOString();
    const amount = Number(reg.feeAmount ?? 0);

    if (amount <= 0) {
      const { error: updErr } = await sb
        .from("registrations")
        .update({
          status: "APPROVED",
          payment_confirmed: true,
          utr_number: `FREE-${reg.regNo}`,
          rejection_reason: null,
          reviewed_at: now,
          reviewed_by: null,
          updated_at: now,
        })
        .eq("id", reg.id);
      if (updErr) throw new Error(updErr.message);
      const updated = await getRegistrationById(reg.id);
      return jsonNoStore({ ok: true, registration: updated, paidAmount: 0 });
    }

    // Deduct atomically from wallet first (fails cleanly if insufficient balance)
    const { newAvailableBalance } = await debitWalletForExam({
      userId: session.userId,
      examId: exam.id,
      examCode: exam.code,
      examTitle: exam.title,
      registrationId: reg.id,
      regNo: reg.regNo,
      amount,
    });

    const { error: updErr } = await sb
      .from("registrations")
      .update({
        status: "APPROVED",
        payment_confirmed: true,
        utr_number: `WALLET-${reg.regNo}`,
        rejection_reason: null,
        reviewed_at: now,
        reviewed_by: null,
        updated_at: now,
      })
      .eq("id", reg.id);

    if (updErr) {
      throw new Error(updErr.message);
    }

    const updated = await getRegistrationById(reg.id);
    return jsonNoStore({
      ok: true,
      registration: updated,
      paidAmount: amount,
      newAvailableBalance,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to pay using wallet." },
      { status: 400 }
    );
  }
}
