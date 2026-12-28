import { NextResponse } from "next/server";
import { z } from "zod";
import { deletePromoCode, updatePromoCode } from "@/lib/repo";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const patchSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/, "Use only letters, numbers, hyphens, or underscores.")
    .optional(),
  examId: z.string().trim().nullable().optional(),
  discountPercent: z.number().positive().max(100).optional(),
  maxUses: z.number().int().min(1).max(1000000).nullable().optional(),
  expiresAt: z.string().trim().nullable().optional(),
  isActive: z.boolean().optional(),
  description: z.string().trim().max(200).nullable().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid promo code update." },
      { status: 400 }
    );
  }

  try {
    const promoCode = await updatePromoCode(id, parsed.data);
    if (!promoCode) {
      return NextResponse.json({ error: "Promo code not found." }, { status: 404 });
    }
    return jsonNoStore({ promoCode });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update promo code.";
    if (msg.includes("duplicate key") || msg.includes("unique")) {
      return NextResponse.json(
        { error: "Another promo code already uses that code name." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  try {
    const ok = await deletePromoCode(id);
    if (!ok) {
      return NextResponse.json({ error: "Promo code not found." }, { status: 404 });
    }
    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete promo code." },
      { status: 500 }
    );
  }
}
