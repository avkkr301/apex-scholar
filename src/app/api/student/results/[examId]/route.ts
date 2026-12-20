import { NextResponse } from "next/server";
import { readDb } from "@/lib/db";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";

export async function GET(
  _req: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { examId } = await context.params;
  const db = readDb();
  const exam = db.exams.find((e) => e.id === examId);
  if (!exam) {
    return NextResponse.json({ error: "Exam not found." }, { status: 404 });
  }

  if (!exam.resultsPublished && session.role !== "admin") {
    return NextResponse.json(
      { error: "Results for this exam have not been published by the admin yet." },
      { status: 403 }
    );
  }

  const result = db.results.find(
    (r) => r.examId === examId && r.userId === session.userId
  );
  if (!result) {
    return NextResponse.json(
      { error: "No result found for your account in this exam." },
      { status: 404 }
    );
  }

  const topper = db.results.find((r) => r.examId === examId && r.rank === 1);

  return jsonNoStore({
    exam: {
      id: exam.id,
      title: exam.title,
      code: exam.code,
      examDate: exam.examDate,
      prizeAmount: exam.prizeAmount,
      negativeMarks: exam.negativeMarks,
    },
    result,
    topper: topper
      ? {
          name: topper.studentName,
          college: topper.college,
          score: topper.score,
          totalMarks: topper.totalMarks,
        }
      : null,
  });
}
