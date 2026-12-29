import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";
import { adminCreateManualTransaction } from "@/lib/wallet";

const adjustSchema = z.object({
  userId: z.string().trim().min(1, "Select a student."),
  type: z.enum(["CREDIT", "DEBIT"]),
  amount: z.number().finite().positive("Amount must be greater than ₹0.").max(1000000),
  description: z.string().trim().min(3, "Enter a short reason/description.").max(300),
});

export async function POST(req: Request) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = adjustSchema.safeParse({
    ...body,
    amount: body?.amount !== undefined ? Number(body.amount) : NaN,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid wallet adjustment." },
      { status: 400 }
    );
  }

  try {
    const transaction = await adminCreateManualTransaction({
      userId: parsed.data.userId,
      type: parsed.data.type,
      amount: parsed.data.amount,
      description: parsed.data.description,
      adminId: session.userId,
    });
    return jsonNoStore({ ok: true, transaction }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to adjust wallet." },
      { status: 400 }
    );
  }
}
