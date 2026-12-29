import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { calculatePromoDiscount, getPromoCodeByCode } from "@/lib/repo";
import { jsonNoStore, requireAuth } from "@/lib/auth-guards";

const schema = z.object({
  code: z.string().trim().min(1, "Enter a promo code.").max(40),
  courseId: z.string().uuid("Invalid course."),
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
    const sb = getSupabaseAdmin();
    const [{ data: course }, promo] = await Promise.all([
      sb
        .from("courses")
        .select("id, title, fee")
        .eq("id", parsed.data.courseId)
        .maybeSingle(),
      getPromoCodeByCode(parsed.data.code),
    ]);

    if (!course) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }
    if (!promo) {
      return NextResponse.json({ error: "Promo code not found." }, { status: 404 });
    }
    if (!promo.isActive) {
      return NextResponse.json({ error: "This promo code has been disabled." }, { status: 400 });
    }
    if (promo.expiresAt && new Date(promo.expiresAt).getTime() <= Date.now()) {
      return NextResponse.json({ error: "This promo code has expired." }, { status: 400 });
    }
    if (promo.maxUses !== null && promo.maxUses !== undefined && promo.usedCount >= promo.maxUses) {
      return NextResponse.json(
        { error: "This promo code has reached its maximum usage limit." },
        { status: 400 }
      );
    }

    // If promo is scoped to a specific exam only, check course_id optional match
    if (promo.examId) {
      return NextResponse.json(
        { error: "This promo code is valid for a specific exam only, not courses." },
        { status: 400 }
      );
    }

    const baseFee = Math.max(0, Number(course.fee ?? 0));
    const calc = calculatePromoDiscount(baseFee, promo.discountPercent);

    return jsonNoStore({
      valid: true,
      code: promo.code,
      discountPercent: promo.discountPercent,
      description: promo.description ?? null,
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
