import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteContactMessage, updateContactMessage } from "@/lib/repo";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const patchSchema = z.object({
  status: z.enum(["NEW", "IN_REVIEW", "RESOLVED"]).optional(),
  adminNote: z.string().trim().max(1000).optional(),
  adminReply: z.string().trim().max(2000).optional(),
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
      { error: parsed.error.issues[0]?.message ?? "Invalid message update." },
      { status: 400 }
    );
  }

  try {
    const updated = await updateContactMessage(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }
    return jsonNoStore({ message: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update message." },
      { status: 500 }
    );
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
    const deleted = await deleteContactMessage(id);
    if (!deleted) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }
    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete message." },
      { status: 500 }
    );
  }
}
