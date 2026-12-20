import { NextResponse } from "next/server";
import { z } from "zod";
import { gradeExamAndSaveResults, mutateDb } from "@/lib/db";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const schema = z.object({
  examId: z.string().trim().min(1),
});

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Select an exam to generate results." }, { status: 400 });
  }

  try {
    const outcome = await mutateDb((db) => {
      const results = gradeExamAndSaveResults(db, parsed.data.examId);
      const exam = db.exams.find((e) => e.id === parsed.data.examId)!;
      return { exam, results };
    });

    return jsonNoStore({
      ok: true,
      exam: outcome.exam,
      count: outcome.results.length,
      results: outcome.results,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate results." },
      { status: 404 }
    );
  }
}
