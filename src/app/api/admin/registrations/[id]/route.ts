import { NextResponse } from "next/server";
import { z } from "zod";
import { getRegistrationById, moderateRegistration } from "@/lib/repo";
import { refundPartialWalletFromRegistration } from "@/lib/wallet";
import { creditReferralBonusIfEligible } from "@/lib/referrals";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const schema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  rejectionReason: z.string().trim().max(300).optional(),
  refundWallet: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status update" }, { status: 400 });
  }

  try {
    let refundedAmount = 0;
    if (parsed.data.status === "REJECTED" && parsed.data.refundWallet) {
      const existing = await getRegistrationById(id);
      if (existing && (existing.walletAmountUsed ?? 0) > 0) {
        const refRes = await refundPartialWalletFromRegistration({
          registrationId: id,
          reason: `Admin rejected ${existing.regNo} and refunded wallet split${parsed.data.rejectionReason ? `: ${parsed.data.rejectionReason}` : ""}`,
          actorUserId: session.userId,
        });
        refundedAmount = refRes.refundedAmount;
      }
    }

    const registration = await moderateRegistration(
      id,
      parsed.data.status,
      session.userId,
      parsed.data.rejectionReason
    );
    if (!registration) {
      return NextResponse.json({ error: "Registration not found" }, { status: 404 });
    }

    let referralCredited = false;
    if (parsed.data.status === "APPROVED") {
      referralCredited = await creditReferralBonusIfEligible({
        refereeId: registration.userId,
        reason: `Exam Registration ${registration.regNo}`,
      });
    }

    return jsonNoStore({ registration, refundedAmount, referralCredited });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update registration." },
      { status: 500 }
    );
  }
}
