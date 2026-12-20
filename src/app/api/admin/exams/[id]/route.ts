import { NextResponse } from "next/server";
import { z } from "zod";
import { mutateDb } from "@/lib/db";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const updateExamSchema = z.object({
  code: z.string().trim().min(2).max(20).optional(),
  title: z.string().trim().min(3).max(150).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().min(5).max(800).optional(),
  examDate: z.string().trim().min(4).optional(),
  durationMinutes: z.number().int().min(1).max(300).optional(),
  fee: z.number().min(0).max(50000).optional(),
  prizeAmount: z.number().min(0).max(10000000).optional(),
  prizeDetails: z.string().trim().max(300).optional(),
  negativeMarks: z.number().min(0).max(10).optional(),
  passingPercentage: z.number().min(0).max(100).optional(),
  maxTabSwitches: z.number().int().min(1).max(10).optional(),
  shuffleQuestions: z.boolean().optional(),
  instructions: z.array(z.string().trim().min(1).max(300)).optional(),
  status: z.enum(["UPCOMING", "LIVE", "COMPLETED", "ARCHIVED"]).optional(),
  featured: z.boolean().optional(),
  visibleOnLanding: z.boolean().optional(),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updateExamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid exam update" },
      { status: 400 }
    );
  }

  const outcome = await mutateDb((db) => {
    const exam = db.exams.find((e) => e.id === id);
    if (!exam) return { error: "Exam not found", status: 404 as const };
    Object.assign(exam, parsed.data);
    if (parsed.data.code) exam.code = parsed.data.code.toUpperCase();
    exam.updatedAt = new Date().toISOString();
    return { exam };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  return jsonNoStore({ exam: outcome.exam });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const outcome = await mutateDb((db) => {
    const exists = db.exams.some((e) => e.id === id);
    if (!exists) return { error: "Exam not found", status: 404 as const };
    db.exams = db.exams.filter((e) => e.id !== id);
    db.questions = db.questions.filter((q) => q.examId !== id);
    db.registrations = db.registrations.filter((r) => r.examId !== id);
    db.attempts = db.attempts.filter((a) => a.examId !== id);
    db.results = db.results.filter((r) => r.examId !== id);
    return { ok: true };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  return jsonNoStore(outcome);
}
