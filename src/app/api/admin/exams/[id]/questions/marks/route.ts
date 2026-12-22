import { NextResponse } from "next/server";
import { z } from "zod";
import { getExamById, updateAllQuestionsMarks } from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const marksSchema = z.object({
  marks: z
    .number()
    .positive("Marks per question must be greater than 0.")
    .max(100, "Marks per question cannot exceed 100."),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const exam = await getExamById(id);
  if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const parsed = marksSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid marks value." },
      { status: 400 }
    );
  }

  try {
    const result = await updateAllQuestionsMarks(id, parsed.data.marks);
    return jsonNoStore({
      ok: true,
      marks: parsed.data.marks,
      updatedCount: result.updatedCount,
      totalMarks: result.totalMarks,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update question marks." },
      { status: 500 }
    );
  }
}
