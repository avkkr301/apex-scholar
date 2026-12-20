import { NextResponse } from "next/server";
import { z } from "zod";
import { generateId, mutateDb, readDb } from "@/lib/db";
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
  const db = readDb();
  const exam = db.exams.find((e) => e.id === id);
  if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });

  const questions = db.questions
    .filter((q) => q.examId === id)
    .sort((a, b) => a.order - b.order);

  return jsonNoStore({ exam, questions });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);

  const isBulk = body && Array.isArray(body.bulk);
  if (isBulk) {
    const parsed = bulkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid bulk question JSON" },
        { status: 400 }
      );
    }

    const outcome = await mutateDb((db) => {
      const exam = db.exams.find((e) => e.id === id);
      if (!exam) return { error: "Exam not found", status: 404 as const };

      let order = db.questions.filter((q) => q.examId === id).length;
      const now = new Date().toISOString();
      const added = parsed.data.bulk.map((item) => {
        order += 1;
        const q = {
          id: generateId("q"),
          examId: id,
          order,
          text: item.text,
          options: item.options,
          correctOption: item.correctOption,
          marks: item.marks,
          explanation: item.explanation || undefined,
          createdAt: now,
        };
        db.questions.push(q);
        return q;
      });
      return { questions: added, addedCount: added.length };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }
    return jsonNoStore(outcome, { status: 201 });
  }

  const parsed = singleQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid question fields" },
      { status: 400 }
    );
  }

  const outcome = await mutateDb((db) => {
    const exam = db.exams.find((e) => e.id === id);
    if (!exam) return { error: "Exam not found", status: 404 as const };

    const existingCount = db.questions.filter((q) => q.examId === id).length;
    const question = {
      id: generateId("q"),
      examId: id,
      order: existingCount + 1,
      text: parsed.data.text,
      options: parsed.data.options,
      correctOption: parsed.data.correctOption,
      marks: parsed.data.marks,
      explanation: parsed.data.explanation || undefined,
      createdAt: new Date().toISOString(),
    };
    db.questions.push(question);
    return { question };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }
  return jsonNoStore(outcome, { status: 201 });
}
