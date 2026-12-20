import { NextResponse } from "next/server";
import { readDb } from "@/lib/db";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

export async function GET(
  _req: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { examId } = await context.params;
  const db = readDb();
  const exam = db.exams.find((e) => e.id === examId);
  if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });

  const results = db.results
    .filter((r) => r.examId === examId)
    .sort((a, b) => a.rank - b.rank)
    .map((r) => {
      const attempt = db.attempts.find((a) => a.id === r.attemptId);
      return {
        ...r,
        violations: attempt?.violations ?? [],
      };
    });

  const submittedAttempts = db.attempts.filter(
    (a) => a.examId === examId && a.status !== "IN_PROGRESS"
  );
  const inProgressAttempts = db.attempts.filter(
    (a) => a.examId === examId && a.status === "IN_PROGRESS"
  );

  return jsonNoStore({
    exam,
    stats: {
      totalRegistered: db.registrations.filter((r) => r.examId === examId).length,
      approvedCount: db.registrations.filter((r) => r.examId === examId && r.status === "APPROVED").length,
      submittedCount: submittedAttempts.length,
      inProgressCount: inProgressAttempts.length,
      generatedCount: results.length,
      questionCount: db.questions.filter((q) => q.examId === examId).length,
    },
    results,
  });
}
