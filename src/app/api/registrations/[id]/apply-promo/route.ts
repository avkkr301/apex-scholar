import { NextResponse } from "next/server";
import { z } from "zod";
import {
  applyPromoToRegistration,
  calculatePromoDiscount,
  claimPromoCodeUse,
  getPromoCodeByCode,
  getRegistrationById,
  getSettings,
  getUserById,
  releasePromoCodeUse,
  validatePromoEligibility,
} from "@/lib/repo";
import { getSession } from "@/lib/session";
import { jsonNoStore } from "@/lib/auth-guards";
import { generateUpiQrDataUrl } from "@/lib/upi";

const schema = z.object({
  code: z.string().trim().min(1, "Enter a promo code.").max(40),
  regNo: z.string().trim().optional(),
  contact: z.string().trim().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter a valid promo code." },
      { status: 400 }
    );
  }

  try {
    const reg = await getRegistrationById(id);
    if (!reg) {
      return NextResponse.json({ error: "Registration not found." }, { status: 404 });
    }

    const session = await getSession();
    const isSessionOwner =
      session && (session.userId === reg.userId || session.role === "admin");

    let isLookupOwner = false;
    if (
      !isSessionOwner &&
      parsed.data.regNo &&
      parsed.data.contact &&
      reg.regNo.toUpperCase() === parsed.data.regNo.trim().toUpperCase()
    ) {
      const owner = await getUserById(reg.userId);
      const contactLower = parsed.data.contact.trim().toLowerCase();
      if (
        owner &&
        (owner.email.toLowerCase() === contactLower || owner.mobile === parsed.data.contact.trim())
      ) {
        isLookupOwner = true;
      }
    }

    if (!isSessionOwner && !isLookupOwner) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    if (reg.status !== "AWAITING_SCREENSHOT" && reg.status !== "REJECTED") {
      return NextResponse.json(
        { error: "Promo codes can only be applied to pending/unpaid registrations." },
        { status: 400 }
      );
    }

    if (reg.promoCode) {
      return NextResponse.json(
        { error: `Promo code ${reg.promoCode} is already applied to this registration.` },
        { status: 409 }
      );
    }

    const promo = await getPromoCodeByCode(parsed.data.code);
    const check = validatePromoEligibility(promo, reg.examId);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const claimed = await claimPromoCodeUse(check.promo);
    if (!claimed) {
      return NextResponse.json(
        { error: "This promo code just reached its limit or was disabled." },
        { status: 409 }
      );
    }

    const baseFee = reg.originalFee ?? reg.feeAmount;
    const calc = calculatePromoDiscount(baseFee, check.promo.discountPercent);

    const updated = await applyPromoToRegistration(reg.id, {
      promoCodeId: check.promo.id,
      promoCode: check.promo.code,
      originalFee: calc.originalFee,
      discountAmount: calc.discountAmount,
      finalFee: calc.finalFee,
      autoApproveFree: calc.isFree,
    });

    if (!updated) {
      await releasePromoCodeUse(check.promo.id);
      return NextResponse.json({ error: "Failed to apply promo code." }, { status: 500 });
    }

    if (calc.isFree) {
      return jsonNoStore({
        registration: updated,
        autoApproved: true,
        promo: {
          code: check.promo.code,
          discountPercent: check.promo.discountPercent,
          originalFee: calc.originalFee,
          discountAmount: calc.discountAmount,
          finalFee: 0,
        },
        payment: null,
      });
    }

    const settings = await getSettings();
    const note = `${settings.upiNotePrefix} ${updated.regNo}`;
    const qrDataUrl = await generateUpiQrDataUrl({
      upiId: settings.upiId,
      payeeName: settings.upiPayeeName,
      amount: calc.finalFee > 0 ? calc.finalFee : undefined,
      note,
    });

    return jsonNoStore({
      registration: updated,
      autoApproved: false,
      promo: {
        code: check.promo.code,
        discountPercent: check.promo.discountPercent,
        originalFee: calc.originalFee,
        discountAmount: calc.discountAmount,
        finalFee: calc.finalFee,
      },
      payment: {
        upiPayeeName: settings.upiPayeeName,
        amount: calc.finalFee,
        note,
        qrDataUrl,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to apply promo code." },
      { status: 500 }
    );
  }
}
