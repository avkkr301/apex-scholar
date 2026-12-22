import { NextResponse } from "next/server";
import { z } from "zod";
import { copyQuestionsFromExam, getExamById } from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const copySchema = z.object({
  sourceExamId: z.string().trim().min(1, "Select a source exam."),
  mode: z.enum(["append", "replace"]).default("append"),
  questionIds: z.array(z.string().min(1)).optional(),
  marksOverride: z.number().positive().max(100).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id: targetExamId } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = copySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid copy request" },
      { status: 400 }
    );
  }

  try {
    const [sourceExam, targetExam] = await Promise.all([
      getExamById(parsed.data.sourceExamId),
      getExamById(targetExamId),
    ]);

    if (!sourceExam) {
      return NextResponse.json({ error: "Source exam not found." }, { status: 404 });
    }
    if (!targetExam) {
      return NextResponse.json({ error: "Target exam not found." }, { status: 404 });
    }

    const copied = await copyQuestionsFromExam(sourceExam.id, targetExam.id, {
      mode: parsed.data.mode,
      questionIds: parsed.data.questionIds,
      marksOverride: parsed.data.marksOverride,
    });

    return jsonNoStore({
      ok: true,
      copiedCount: copied.length,
      mode: parsed.data.mode,
      sourceExamTitle: sourceExam.title,
      sourceExamCode: sourceExam.code,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to copy questions." },
      { status: 400 }
    );
  }
}
