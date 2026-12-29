import { NextResponse } from "next/server";
import { getRegistrationById, getSettings, getUserById } from "@/lib/repo";
import { getSession } from "@/lib/session";
import { jsonNoStore } from "@/lib/auth-guards";
import { generateUpiQrDataUrl, resolveUpiAmount } from "@/lib/upi";

/**
 * Always generates a fresh dynamic UPI QR directly from live Supabase site_settings
 * so any admin UPI ID / Display Name / Amount update reflects instantly on every
 * exam registration — including pending & rejected ones.
 * Never exposes the raw UPI ID or raw upi:// URI to students.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const reg = await getRegistrationById(id);
    if (!reg) {
      return NextResponse.json({ error: "Registration not found." }, { status: 404 });
    }

    const session = await getSession();
    const url = new URL(req.url);
    const regNoParam = (url.searchParams.get("regNo") ?? "").trim().toUpperCase();
    const contactParam = (url.searchParams.get("contact") ?? "").trim().toLowerCase();

    const isSessionOwner =
      session && (session.userId === reg.userId || session.role === "admin");

    let isLookupOwner = false;
    if (!isSessionOwner && regNoParam && contactParam && reg.regNo.toUpperCase() === regNoParam) {
      const owner = await getUserById(reg.userId);
      if (
        owner &&
        (owner.email.toLowerCase() === contactParam || owner.mobile === contactParam)
      ) {
        isLookupOwner = true;
      }
    }

    if (!isSessionOwner && !isLookupOwner) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const settings = await getSettings();
    const hasPromoDiscount = Boolean(reg.promoCode) || (reg.discountAmount ?? 0) > 0;
    const walletUsed = reg.walletAmountUsed ?? 0;
    const hasSplitOrDiscount = hasPromoDiscount || walletUsed > 0;
    const activeAmount = hasSplitOrDiscount
      ? reg.feeAmount
      : resolveUpiAmount(settings, reg.feeAmount);
    const note = `${settings.upiNotePrefix} ${reg.regNo}`;
    const qrDataUrl = await generateUpiQrDataUrl({
      upiId: settings.upiId,
      payeeName: settings.upiPayeeName,
      amount: activeAmount > 0 ? activeAmount : undefined,
      note,
    });

    return jsonNoStore({
      payment: {
        upiPayeeName: settings.upiPayeeName,
        amount: activeAmount,
        originalAmount: hasSplitOrDiscount ? reg.originalFee : undefined,
        discountAmount: hasPromoDiscount ? reg.discountAmount : undefined,
        promoCode: reg.promoCode,
        walletAmountUsed: walletUsed > 0 ? walletUsed : undefined,
        note,
        qrDataUrl,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate fresh QR." },
      { status: 500 }
    );
  }
}
