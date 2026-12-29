import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteQuestionAndRenumber, updateQuestion } from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const updateSchema = z.object({
  text: z.string().trim().min(3).optional(),
  options: z
    .object({
      A: z.string().trim().min(1),
      B: z.string().trim().min(1),
      C: z.string().trim().min(1),
      D: z.string().trim().min(1),
    })
    .optional(),
  correctOption: z.enum(["A", "B", "C", "D"]).optional(),
  marks: z.number().positive().max(100).optional(),
  explanation: z.string().trim().max(500).optional(),
  imageUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((v) => v === "" || /^https?:\/\//i.test(v), "Image URL must start with http:// or https://")
    .nullable()
    .optional(),
  textHi: z.string().trim().max(2000).nullable().optional(),
  optionsHi: z
    .object({
      A: z.string().trim().max(500).optional(),
      B: z.string().trim().max(500).optional(),
      C: z.string().trim().max(500).optional(),
      D: z.string().trim().max(500).optional(),
    })
    .nullable()
    .optional(),
  explanationHi: z.string().trim().max(1000).nullable().optional(),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string; qId: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id, qId } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid question update" }, { status: 400 });
  }

  try {
    const question = await updateQuestion(id, qId, parsed.data);
    if (!question) return NextResponse.json({ error: "Question not found" }, { status: 404 });
    return jsonNoStore({ question });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update question." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; qId: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id, qId } = await context.params;
  try {
    const ok = await deleteQuestionAndRenumber(id, qId);
    if (!ok) return NextResponse.json({ error: "Question not found" }, { status: 404 });
    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete question." },
      { status: 500 }
    );
  }
}
