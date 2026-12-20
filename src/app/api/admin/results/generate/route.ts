import { NextResponse } from "next/server";
import { z } from "zod";
import { getExamById, gradeExamAndSaveResultsInDb } from "@/lib/repo";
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
    const results = await gradeExamAndSaveResultsInDb(parsed.data.examId);
    const exam = await getExamById(parsed.data.examId);
    return jsonNoStore({
      ok: true,
      exam,
      count: results.length,
      results,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate results." },
      { status: 500 }
    );
  }
}
