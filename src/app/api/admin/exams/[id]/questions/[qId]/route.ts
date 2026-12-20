import { NextResponse } from "next/server";
import { z } from "zod";
import { mutateDb } from "@/lib/db";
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

  const outcome = await mutateDb((db) => {
    const q = db.questions.find((item) => item.id === qId && item.examId === id);
    if (!q) return { error: "Question not found", status: 404 as const };
    if (parsed.data.text !== undefined) q.text = parsed.data.text;
    if (parsed.data.options !== undefined) q.options = parsed.data.options;
    if (parsed.data.correctOption !== undefined) q.correctOption = parsed.data.correctOption;
    if (parsed.data.marks !== undefined) q.marks = parsed.data.marks;
    if (parsed.data.explanation !== undefined) q.explanation = parsed.data.explanation || undefined;
    return { question: q };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }
  return jsonNoStore(outcome);
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; qId: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id, qId } = await context.params;
  const outcome = await mutateDb((db) => {
    const before = db.questions.length;
    db.questions = db.questions.filter((item) => !(item.id === qId && item.examId === id));
    if (db.questions.length === before) {
      return { error: "Question not found", status: 404 as const };
    }
    // Re-number remaining questions in this exam
    const remaining = db.questions
      .filter((q) => q.examId === id)
      .sort((a, b) => a.order - b.order);
    remaining.forEach((q, idx) => {
      q.order = idx + 1;
    });
    return { ok: true };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }
  return jsonNoStore(outcome);
}
