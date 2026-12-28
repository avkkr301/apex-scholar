import { NextResponse } from "next/server";
import { z } from "zod";
import { createPromoCode, listPromoCodes } from "@/lib/repo";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const createSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, "Promo code must be at least 3 characters.")
    .max(30, "Promo code cannot exceed 30 characters.")
    .regex(/^[A-Za-z0-9_-]+$/, "Use only letters, numbers, hyphens, or underscores."),
  examId: z.string().trim().nullable().optional(),
  discountPercent: z
    .number()
    .positive("Discount must be greater than 0%.")
    .max(100, "Discount cannot exceed 100%."),
  maxUses: z.number().int().min(1).max(1000000).nullable().optional(),
  expiresAt: z.string().trim().nullable().optional(),
  isActive: z.boolean().default(true),
  description: z.string().trim().max(200).nullable().optional(),
});

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const promoCodes = await listPromoCodes();
    return jsonNoStore({ promoCodes });
  } catch (err) {
    return jsonNoStore(
      { error: err instanceof Error ? err.message : "Failed to load promo codes." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid promo code details." },
      { status: 400 }
    );
  }

  try {
    const promoCode = await createPromoCode({
      code: parsed.data.code.toUpperCase(),
      examId: parsed.data.examId || null,
      discountPercent: parsed.data.discountPercent,
      maxUses: parsed.data.maxUses ?? null,
      expiresAt: parsed.data.expiresAt || null,
      isActive: parsed.data.isActive,
      description: parsed.data.description || null,
    });
    return jsonNoStore({ promoCode }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create promo code.";
    if (msg.includes("duplicate key") || msg.includes("unique")) {
      return NextResponse.json(
        { error: "A promo code with this name already exists." },
        { status: 409 }
      );
    }
    if (msg.includes("promo_codes") || msg.includes("42P01")) {
      return NextResponse.json(
        {
          error:
            "Table public.promo_codes does not exist yet. Run the promo_codes SQL migration in Supabase SQL Editor first.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
