import { NextResponse } from "next/server";
import { z } from "zod";
import { moderateRegistration } from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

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
    return NextResponse.json({ error: "Invalid status update" }, { status: 400 });
  }

  try {
    const registration = await moderateRegistration(
      id,
      parsed.data.status,
      session.userId,
      parsed.data.rejectionReason
    );
    if (!registration) {
      return NextResponse.json({ error: "Registration not found" }, { status: 404 });
    }

    return jsonNoStore({ registration });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update registration." },
      { status: 500 }
    );
  }
}
