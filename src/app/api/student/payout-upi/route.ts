import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { getSavedPayoutUpi, savePayoutUpi } from "@/lib/wallet";

const schema = z.object({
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

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const saved = await getSavedPayoutUpi(session.userId);
    return jsonNoStore(saved);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load saved UPI ID." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid UPI ID." },
      { status: 400 }
    );
  }

  try {
    const saved = await savePayoutUpi({
      userId: session.userId,
      upiId: parsed.data.upiId,
      accountHolderName: parsed.data.accountHolderName,
    });
    return jsonNoStore({ ok: true, savedPayoutUpi: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save payout UPI ID." },
      { status: 400 }
    );
  }
}
