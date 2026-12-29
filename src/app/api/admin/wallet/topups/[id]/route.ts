import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";
import { adminReviewTopup } from "@/lib/wallet";

const schema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  rejectionReason: z.string().trim().max(300).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid top-up review request." },
      { status: 400 }
    );
  }

  try {
    const result = await adminReviewTopup({
      id,
      status: parsed.data.status,
      rejectionReason: parsed.data.rejectionReason,
      adminId: session.userId,
    });
    return jsonNoStore({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review top-up request." },
      { status: 400 }
    );
  }
}
