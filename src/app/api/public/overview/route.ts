import {
  countStudents,
  getSettings,
  listExams,
  listRegistrationStats,
  listToppersByExam,
} from "@/lib/repo";
import { jsonNoStore } from "@/lib/auth-guards";
import type { PublicExam } from "@/lib/types";

export async function GET() {
  try {
    const [settings, allExams, regStats, totalStudents] = await Promise.all([
      getSettings(),
      listExams(),
      listRegistrationStats(),
      countStudents(),
    ]);

    const regCountByExam = new Map<string, number>();
    let approvedCount = 0;
    for (const r of regStats) {
      regCountByExam.set(r.examId, (regCountByExam.get(r.examId) ?? 0) + 1);
      if (r.status === "APPROVED") approvedCount += 1;
    }

    const exams: PublicExam[] = allExams
      .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED")
      .sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime())
      .map((exam) => ({
        ...exam,
        // Publicly show ONLY admin-announced MCQ/mark counts, never actual uploaded QP count
        questionCount: exam.plannedQuestions ?? 0,
        totalMarks: exam.plannedMarks ?? 0,
        registeredCount: regCountByExam.get(exam.id) ?? 0,
      }));

    const publishedExams = allExams.filter((e) => e.resultsPublished);
    const toppersMap = await listToppersByExam(publishedExams.map((e) => e.id));

    const publishedToppers = publishedExams.map((e) => {
      const topper = toppersMap.get(e.id);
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
