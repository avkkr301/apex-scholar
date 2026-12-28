import { NextResponse } from "next/server";
import { z } from "zod";
import {
  calculatePromoDiscount,
  getExamById,
  getPromoCodeByCode,
  getSettings,
  validatePromoEligibility,
} from "@/lib/repo";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { resolveUpiAmount } from "@/lib/upi";

const schema = z.object({
  code: z.string().trim().min(1, "Enter a promo code.").max(40),
  examId: z.string().trim().min(1, "Select an exam."),
});

export async function POST(req: Request) {
  const { error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid promo check." },
      { status: 400 }
    );
  }

  try {
    const [exam, settings, promo] = await Promise.all([
      getExamById(parsed.data.examId),
      getSettings(),
      getPromoCodeByCode(parsed.data.code),
    ]);

    if (!exam) {
      return NextResponse.json({ error: "Exam not found." }, { status: 404 });
    }

    const check = validatePromoEligibility(promo, exam.id);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const baseFee = resolveUpiAmount(settings, exam.fee);
    const calc = calculatePromoDiscount(baseFee, check.promo.discountPercent);

    return jsonNoStore({
      valid: true,
      code: check.promo.code,
      discountPercent: check.promo.discountPercent,
      description: check.promo.description ?? null,
      originalFee: calc.originalFee,
      discountAmount: calc.discountAmount,
      finalFee: calc.finalFee,
      isFree: calc.isFree,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to validate promo code." },
      { status: 500 }
    );
  }
}
