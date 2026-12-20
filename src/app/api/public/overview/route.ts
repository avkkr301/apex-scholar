import { getSettings, listExams, listQuestions, listRegistrations, listResults, listUsers } from "@/lib/repo";
import { jsonNoStore } from "@/lib/auth-guards";
import type { PublicExam } from "@/lib/types";

export async function GET() {
  try {
    const [settings, allExams, allQuestions, allRegs, allResults, allUsers] = await Promise.all([
      getSettings(),
      listExams(),
      listQuestions(),
      listRegistrations(),
      listResults(),
      listUsers(),
    ]);

    const exams: PublicExam[] = allExams
      .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED")
      .sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime())
      .map((exam) => {
        const qs = allQuestions.filter((q) => q.examId === exam.id);
        const totalMarks = qs.reduce((sum, q) => sum + q.marks, 0);
        const registeredCount = allRegs.filter((r) => r.examId === exam.id).length;
        return {
          ...exam,
          questionCount: qs.length,
          totalMarks,
          registeredCount,
        };
      });

    const publishedToppers = allExams
      .filter((e) => e.resultsPublished)
      .map((e) => {
        const topper = allResults.find((r) => r.examId === e.id && r.rank === 1);
        return {
          examId: e.id,
          examTitle: e.title,
          prizeAmount: e.prizeAmount,
          topperName: topper?.studentName ?? null,
          topperCollege: topper?.college ?? null,
          score: topper?.score ?? null,
          totalMarks: topper?.totalMarks ?? null,
        };
      });

    const totalStudents = allUsers.filter((u) => u.role === "student").length;
    const approvedCount = allRegs.filter((r) => r.status === "APPROVED").length;

    // Never expose raw Admin UPI ID to public clients
    const { upiId: _hiddenUpiId, ...publicSettings } = settings;
    void _hiddenUpiId;

    return jsonNoStore({
      settings: publicSettings,
      exams,
      publishedToppers,
      stats: {
        totalExams: exams.length,
        totalStudents,
        approvedCount,
        topperPrizeAmount: settings.topperPrizeAmount,
      },
    });
  } catch (err) {
    return jsonNoStore(
      { error: err instanceof Error ? err.message : "Database connection error" },
      { status: 500 }
    );
  }
}
