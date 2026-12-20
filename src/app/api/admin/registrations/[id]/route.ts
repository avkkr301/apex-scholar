import { NextResponse } from "next/server";
import { z } from "zod";
import { mutateDb } from "@/lib/db";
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

  const outcome = await mutateDb((db) => {
    const reg = db.registrations.find((r) => r.id === id);
    if (!reg) return { error: "Registration not found", status: 404 as const };

    const now = new Date().toISOString();
    reg.status = parsed.data.status;
    reg.rejectionReason =
      parsed.data.status === "REJECTED"
        ? parsed.data.rejectionReason || "Payment screenshot could not be verified. Please re-upload a clear screenshot."
        : undefined;
    reg.reviewedAt = now;
    reg.reviewedBy = session.userId;
    reg.updatedAt = now;
    return { registration: reg };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  return jsonNoStore(outcome);
}
