import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";
import { adminReviewWithdrawal } from "@/lib/wallet";

const reviewSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  payoutUtr: z.string().trim().max(120).optional(),
  adminNote: z.string().trim().max(300).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review request." },
      { status: 400 }
    );
  }

  try {
    const result = await adminReviewWithdrawal({
      id,
      status: parsed.data.status,
      payoutUtr: parsed.data.payoutUtr,
      adminNote: parsed.data.adminNote,
      adminId: session.userId,
    });
    return jsonNoStore({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review withdrawal request." },
      { status: 400 }
    );
  }
}
