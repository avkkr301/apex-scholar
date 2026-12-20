import { NextResponse } from "next/server";
import { z } from "zod";
import { addQuestions, deleteAllQuestions, getExamById, listQuestions } from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const singleQuestionSchema = z.object({
  text: z.string().trim().min(3, "Question text is required"),
  options: z.object({
    A: z.string().trim().min(1, "Option A is required"),
    B: z.string().trim().min(1, "Option B is required"),
    C: z.string().trim().min(1, "Option C is required"),
    D: z.string().trim().min(1, "Option D is required"),
  }),
  correctOption: z.enum(["A", "B", "C", "D"]),
  marks: z.number().positive().max(100).default(4),
  explanation: z.string().trim().max(500).optional(),
});

const bulkSchema = z.object({
  bulk: z.array(singleQuestionSchema).min(1).max(200),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const exam = await getExamById(id);
  if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });

  const questions = await listQuestions(id);
  return jsonNoStore({ exam, questions });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const exam = await getExamById(id);
  if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const isBulk = body && Array.isArray(body.bulk);

  try {
    if (isBulk) {
      const parsed = bulkSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid bulk question JSON" },
          { status: 400 }
        );
      }
      const added = await addQuestions(id, parsed.data.bulk);
      return jsonNoStore({ questions: added, addedCount: added.length }, { status: 201 });
    }

    const parsed = singleQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid question fields" },
        { status: 400 }
      );
    }

    const added = await addQuestions(id, [parsed.data]);
    return jsonNoStore({ question: added[0] }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save question." },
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
  const exam = await getExamById(id);
  if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });

  try {
    const deletedCount = await deleteAllQuestions(id);
    return jsonNoStore({ ok: true, deletedCount });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete questions." },
      { status: 500 }
    );
  }
}
