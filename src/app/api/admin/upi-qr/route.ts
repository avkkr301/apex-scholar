import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";
import { buildUpiUri, generateUpiQrDataUrl } from "@/lib/upi";

const previewSchema = z.object({
  upiId: z
    .string()
    .trim()
    .regex(/^[\w.\-]+@[\w.\-]+$/, "Enter a valid UPI ID (e.g. name@okaxis)"),
  payeeName: z.string().trim().min(2).max(80),
  amount: z.number().min(0).max(100000).optional(),
  note: z.string().trim().max(60).optional(),
});

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = previewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid QR details" },
      { status: 400 }
    );
  }

  const amount =
    typeof parsed.data.amount === "number" && parsed.data.amount > 0
      ? parsed.data.amount
      : undefined;

  const uri = buildUpiUri({
    upiId: parsed.data.upiId,
    payeeName: parsed.data.payeeName,
    amount,
    note: parsed.data.note,
  });

  const qrDataUrl = await generateUpiQrDataUrl({
    upiId: parsed.data.upiId,
    payeeName: parsed.data.payeeName,
    amount,
    note: parsed.data.note,
  });

  return jsonNoStore({ uri, qrDataUrl, amount: amount ?? 0 });
}
