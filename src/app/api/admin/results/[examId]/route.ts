import { NextResponse } from "next/server";
import {
  getExamById,
  listAttempts,
  listQuestions,
  listRegistrations,
  listResults,
} from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

export async function GET(
  _req: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { examId } = await context.params;
  try {
    const exam = await getExamById(examId);
    if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });

    const [regs, attempts, results, qs] = await Promise.all([
      listRegistrations({ examId }),
      listAttempts({ examId }),
      listResults({ examId }),
      listQuestions(examId),
    ]);

    const enriched = results.map((r) => {
      const attempt = attempts.find((a) => a.id === r.attemptId);
      return {
        ...r,
        violations: attempt?.violations ?? [],
      };
    });

    return jsonNoStore({
      exam,
      stats: {
        totalRegistered: regs.length,
        approvedCount: regs.filter((r) => r.status === "APPROVED").length,
        submittedCount: attempts.filter((a) => a.status !== "IN_PROGRESS").length,
        inProgressCount: attempts.filter((a) => a.status === "IN_PROGRESS").length,
        generatedCount: results.length,
        questionCount: qs.length,
      },
      results: enriched,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load results." },
      { status: 500 }
    );
  }
}
