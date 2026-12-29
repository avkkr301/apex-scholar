import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getExamById,
  getRegistrationById,
  getSettings,
} from "@/lib/repo";
import {
  applyPartialWalletToRegistration,
  refundPartialWalletFromRegistration,
} from "@/lib/wallet";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { generateUpiQrDataUrl } from "@/lib/upi";

const applySchema = z.object({
  amount: z.number().finite().positive().max(1000000).optional(),
});

async function buildPaymentPayload(regId: string) {
  const [reg, settings] = await Promise.all([
    getRegistrationById(regId),
    getSettings(),
  ]);
  if (!reg) return null;
  const note = `${settings.upiNotePrefix} ${reg.regNo}`;
  const qrDataUrl = await generateUpiQrDataUrl({
    upiId: settings.upiId,
    payeeName: settings.upiPayeeName,
    amount: reg.feeAmount > 0 ? reg.feeAmount : undefined,
    note,
  });
  return {
    registration: reg,
    payment: {
      upiPayeeName: settings.upiPayeeName,
      amount: reg.feeAmount,
      originalAmount: reg.originalFee,
      discountAmount: reg.discountAmount,
      promoCode: reg.promoCode,
      walletAmountUsed: reg.walletAmountUsed ?? 0,
      note,
      qrDataUrl,
    },
  };
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const parsed = applySchema.safeParse(
    body?.amount !== undefined ? { amount: Number(body.amount) } : {}
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid wallet amount." }, { status: 400 });
  }

  try {
    const reg = await getRegistrationById(id);
    if (!reg || reg.userId !== session.userId) {
      return NextResponse.json({ error: "Registration not found." }, { status: 404 });
    }
    if (reg.status !== "AWAITING_SCREENSHOT" && reg.status !== "REJECTED") {
      return NextResponse.json(
        { error: "Wallet split can only be applied before payment approval." },
        { status: 409 }
      );
    }

    const exam = await getExamById(reg.examId);
    if (!exam) {
      return NextResponse.json({ error: "Exam not found." }, { status: 404 });
    }

    const result = await applyPartialWalletToRegistration({
      registrationId: reg.id,
      userId: session.userId,
      examId: exam.id,
      examCode: exam.code,
      examTitle: exam.title,
      regNo: reg.regNo,
      currentFeeAmount: reg.feeAmount,
      currentOriginalFee: reg.originalFee,
      currentWalletUsed: reg.walletAmountUsed ?? 0,
      amountToApply: parsed.data.amount,
    });

    const refreshed = await buildPaymentPayload(reg.id);
    return jsonNoStore({
      ok: true,
      ...result,
      registration: refreshed?.registration ?? reg,
      payment: result.fullyPaid ? null : refreshed?.payment ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to apply wallet balance." },
      { status: 400 }
    );
  }
}

export async function DELETE(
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
    if (reg.status !== "AWAITING_SCREENSHOT" && reg.status !== "REJECTED") {
      return NextResponse.json(
        { error: "Cannot remove wallet split after payment submission or approval." },
        { status: 409 }
      );
    }

    const result = await refundPartialWalletFromRegistration({
      registrationId: reg.id,
      reason: `Student removed wallet split from ${reg.regNo} (refunded to wallet)`,
      actorUserId: session.userId,
    });

    const refreshed = await buildPaymentPayload(reg.id);
    return jsonNoStore({
      ok: true,
      ...result,
      registration: refreshed?.registration ?? reg,
      payment: refreshed?.payment ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to remove wallet split." },
      { status: 400 }
    );
  }
}
