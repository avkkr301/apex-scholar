import { NextResponse } from "next/server";
import { z } from "zod";
import { gradeExamAndSaveResults, mutateDb } from "@/lib/db";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const schema = z.object({
  examId: z.string().trim().min(1),
  published: z.boolean(),
});

export async function PATCH(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid publish request" }, { status: 400 });
  }

  const outcome = await mutateDb((db) => {
    const exam = db.exams.find((e) => e.id === parsed.data.examId);
    if (!exam) return { error: "Exam not found", status: 404 as const };

    if (parsed.data.published) {
      // Ensure results exist / are freshly generated when publishing
      const existing = db.results.filter((r) => r.examId === exam.id);
      if (existing.length === 0) {
        gradeExamAndSaveResults(db, exam.id);
      }
      exam.status = exam.status === "LIVE" ? "COMPLETED" : exam.status;
    }

    exam.resultsPublished = parsed.data.published;
    exam.updatedAt = new Date().toISOString();

    return {
      exam,
      resultCount: db.results.filter((r) => r.examId === exam.id).length,
    };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  return jsonNoStore(outcome);
}
