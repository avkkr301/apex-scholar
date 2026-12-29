import { NextResponse } from "next/server";
import { z } from "zod";
import {
  calculatePromoDiscount,
  claimPromoCodeUse,
  createRegistration,
  getExamById,
  getPromoCodeByCode,
  getSettings,
  getUserById,
  listRegistrations,
  releasePromoCodeUse,
  validatePromoEligibility,
} from "@/lib/repo";
import { getMissingProfileFields } from "@/lib/profile";
import { getSupabaseAdmin } from "@/lib/supabase";
import { debitWalletForExam, getUserWalletSummary } from "@/lib/wallet";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { generateUpiQrDataUrl, resolveUpiAmount } from "@/lib/upi";

const schema = z.object({
  examId: z.string().trim().min(1),
  promoCode: z.string().trim().max(40).optional(),
  payWithWallet: z.boolean().optional(),
});

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please select a valid exam." }, { status: 400 });
  }

  let claimedPromoId: string | null = null;
  try {
    const user = await getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const profileCheck = getMissingProfileFields(user);
    if (!profileCheck.isComplete) {
      return NextResponse.json(
        {
          error: `Please complete your profile before applying for an exam (missing: ${profileCheck.missing.slice(0, 3).join(", ")}${profileCheck.missing.length > 3 ? ` +${profileCheck.missing.length - 3} more` : ""}).`,
          code: "PROFILE_INCOMPLETE",
          missingFields: profileCheck.missing,
        },
        { status: 400 }
      );
    }

    const exam = await getExamById(parsed.data.examId);
    if (!exam || exam.status === "ARCHIVED") {
      return NextResponse.json({ error: "Exam not found." }, { status: 404 });
    }

    const myRegs = await listRegistrations({ userId: session.userId, examId: exam.id });
    if (myRegs.length > 0) {
      return NextResponse.json(
        { error: "You are already registered for this exam." },
        { status: 409 }
      );
    }

    const settings = await getSettings();
    const originalFee = resolveUpiAmount(settings, exam.fee);
    let feeAmount = originalFee;
    let discountAmount = 0;
    let appliedPromoCode: string | undefined;
    let appliedPromoId: string | undefined;
    let autoApproveFree = originalFee === 0;

    if (parsed.data.promoCode && parsed.data.promoCode.trim().length > 0) {
      const promo = await getPromoCodeByCode(parsed.data.promoCode);
      const check = validatePromoEligibility(promo, exam.id);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      const claimed = await claimPromoCodeUse(check.promo);
      if (!claimed) {
        return NextResponse.json(
          { error: "This promo code just reached its usage limit or was disabled." },
          { status: 409 }
        );
      }
      claimedPromoId = check.promo.id;
      const calc = calculatePromoDiscount(originalFee, check.promo.discountPercent);
      feeAmount = calc.finalFee;
      discountAmount = calc.discountAmount;
      appliedPromoCode = check.promo.code;
      appliedPromoId = check.promo.id;
      autoApproveFree = calc.isFree;
    }

    // Pre-check wallet balance BEFORE claiming promo code or creating registration
    const wantsWalletPay = Boolean(parsed.data.payWithWallet) && !autoApproveFree;
    if (wantsWalletPay) {
      const walletSummary = await getUserWalletSummary(session.userId);
      if (!walletSummary.tableReady) {
        if (claimedPromoId) await releasePromoCodeUse(claimedPromoId).catch(() => {});
        return NextResponse.json(
          { error: "Wallet system is not activated yet. Please pay via UPI QR." },
          { status: 400 }
        );
      }
      if (walletSummary.availableBalance < feeAmount) {
        if (claimedPromoId) await releasePromoCodeUse(claimedPromoId).catch(() => {});
        const shortfall = Math.round((feeAmount - walletSummary.availableBalance) * 100) / 100;
        return NextResponse.json(
          {
            error: `Insufficient wallet balance (Available: ₹${walletSummary.availableBalance.toLocaleString("en-IN")}, Required: ₹${feeAmount.toLocaleString("en-IN")}). Please add ₹${shortfall.toLocaleString("en-IN")} more to your wallet or pay via UPI QR.`,
            code: "INSUFFICIENT_WALLET",
          },
          { status: 400 }
        );
      }
    }

    const registration = await createRegistration(session.userId, exam.id, feeAmount, {
      promoCodeId: appliedPromoId,
      promoCode: appliedPromoCode,
      originalFee,
      discountAmount,
      autoApproveFree: autoApproveFree || wantsWalletPay,
    });

    if (wantsWalletPay) {
      try {
        const { newAvailableBalance } = await debitWalletForExam({
          userId: session.userId,
          examId: exam.id,
          examCode: exam.code,
          examTitle: exam.title,
          registrationId: registration.id,
          regNo: registration.regNo,
          amount: feeAmount,
        });
        const sb = getSupabaseAdmin();
        await sb
          .from("registrations")
          .update({ utr_number: `WALLET-${registration.regNo}` })
          .eq("id", registration.id);

        claimedPromoId = null;
        return jsonNoStore(
          {
            registration: { ...registration, utrNumber: `WALLET-${registration.regNo}` },
            autoApproved: true,
            paidViaWallet: true,
            newAvailableBalance,
            exam: { id: exam.id, title: exam.title, code: exam.code, fee: feeAmount },
            payment: null,
          },
          { status: 201 }
        );
      } catch (walletErr) {
        // Roll back registration and promo claim cleanly so zero orphan state
        const sb = getSupabaseAdmin();
        await sb.from("registrations").delete().eq("id", registration.id);
        if (claimedPromoId) {
          await releasePromoCodeUse(claimedPromoId).catch(() => {});
          claimedPromoId = null;
        }
        return NextResponse.json(
          {
            error:
              walletErr instanceof Error
                ? walletErr.message
                : "Wallet deduction failed. Please try again.",
          },
          { status: 400 }
        );
      }
    }

    // Clear rollback marker now that registration succeeded
    claimedPromoId = null;

    if (autoApproveFree) {
      return jsonNoStore(
        {
          registration,
          autoApproved: true,
          exam: { id: exam.id, title: exam.title, code: exam.code, fee: 0 },
          payment: null,
        },
        { status: 201 }
      );
    }

    const note = `${settings.upiNotePrefix} ${registration.regNo}`;
    const qrDataUrl = await generateUpiQrDataUrl({
      upiId: settings.upiId,
      payeeName: settings.upiPayeeName,
      amount: feeAmount > 0 ? feeAmount : undefined,
      note,
    });

    return jsonNoStore(
      {
        registration,
        autoApproved: false,
        exam: { id: exam.id, title: exam.title, code: exam.code, fee: feeAmount },
        payment: {
          upiPayeeName: settings.upiPayeeName,
          amount: feeAmount,
          originalAmount: discountAmount > 0 ? originalFee : undefined,
          discountAmount: discountAmount > 0 ? discountAmount : undefined,
          promoCode: appliedPromoCode,
          note,
          qrDataUrl,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (claimedPromoId) {
      await releasePromoCodeUse(claimedPromoId).catch(() => {});
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Enrollment failed." },
      { status: 500 }
    );
  }
}
