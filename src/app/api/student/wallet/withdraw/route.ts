import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { createWithdrawalRequest } from "@/lib/wallet";

const withdrawSchema = z.object({
  amount: z.number().finite().positive("Enter an amount greater than ₹0.").max(1000000),
  upiId: z
    .string()
    .trim()
    .min(5, "Enter a valid UPI ID (e.g., name@okaxis).")
    .max(120)
    .refine(
      (v) => /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/.test(v),
      "Enter a valid UPI ID format (example: yourname@okaxis or 9876543210@ybl)."
    ),
  accountHolderName: z.string().trim().max(120).optional(),
});

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = withdrawSchema.safeParse({
    ...body,
    amount: body?.amount !== undefined ? Number(body.amount) : NaN,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid redemption request." },
      { status: 400 }
    );
  }

  try {
    const { request, summary } = await createWithdrawalRequest({
      userId: session.userId,
      amount: parsed.data.amount,
      upiId: parsed.data.upiId,
      accountHolderName: parsed.data.accountHolderName,
    });
    return jsonNoStore({ ok: true, request, summary }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit redemption request." },
      { status: 400 }
    );
  }
}
