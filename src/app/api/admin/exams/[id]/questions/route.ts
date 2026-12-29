import { NextResponse } from "next/server";
import { z } from "zod";
import { addQuestions, deleteAllQuestions, getExamById, listQuestions } from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const optionalOptionsHiSchema = z
  .object({
    A: z.string().trim().max(500).optional(),
    B: z.string().trim().max(500).optional(),
    C: z.string().trim().max(500).optional(),
    D: z.string().trim().max(500).optional(),
  })
  .optional();

const singleQuestionSchema = z.object({
  text: z.string().trim().min(3, "Question text is required"),
  options: z.object({
    A: z.string().trim().min(1, "Option A is required"),
    B: z.string().trim().min(1, "Option B is required"),
    C: z.string().trim().min(1, "Option C is required"),
    D: z.string().trim().min(1, "Option D is required"),
  }),
  correctOption: z.enum(["A", "B", "C", "D"]),
  marks: z.number().positive().max(100).optional(),
  explanation: z.string().trim().max(500).optional(),
  imageUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((v) => v === "" || /^https?:\/\//i.test(v), "Image URL must start with http:// or https://")
    .optional(),
  textHi: z.string().trim().max(2000).optional(),
  optionsHi: optionalOptionsHiSchema,
  explanationHi: z.string().trim().max(1000).optional(),
});

const bulkSchema = z.object({
  bulk: z.array(singleQuestionSchema).min(1).max(200),
  overrideMarks: z.number().positive().max(100).optional(),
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
    const existing = await listQuestions(id);
    const defaultMarks = existing[0]?.marks ?? 1;

    if (isBulk) {
      const parsed = bulkSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid bulk question JSON" },
          { status: 400 }
        );
      }
      const override = parsed.data.overrideMarks;
      const items = parsed.data.bulk.map((q) => ({
        ...q,
        marks: override && override > 0 ? override : q.marks ?? defaultMarks,
      }));
      const added = await addQuestions(id, items);
      return jsonNoStore({ questions: added, addedCount: added.length }, { status: 201 });
    }

    const parsed = singleQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid question fields" },
        { status: 400 }
      );
    }

    const added = await addQuestions(id, [
      { ...parsed.data, marks: parsed.data.marks ?? defaultMarks },
    ]);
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
