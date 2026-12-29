import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { createTopupRequest, getUserWalletSummary } from "@/lib/wallet";

const schema = z.object({
  amount: z
    .number()
    .finite()
    .min(1, "Minimum add-balance amount is ₹1.")
    .max(100000, "Maximum single add-balance amount is ₹1,00,000."),
});

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse({
    amount: body?.amount !== undefined ? Number(body.amount) : NaN,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid amount." },
      { status: 400 }
    );
  }

  try {
    const request = await createTopupRequest({
      userId: session.userId,
      amount: parsed.data.amount,
    });
    const summary = await getUserWalletSummary(session.userId);
    return jsonNoStore({ ok: true, request, summary }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to start top-up request." },
      { status: 400 }
    );
  }
}
