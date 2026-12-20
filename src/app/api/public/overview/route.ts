import { readDb } from "@/lib/db";
import { jsonNoStore } from "@/lib/auth-guards";
import type { PublicExam } from "@/lib/types";

export async function GET() {
  const db = readDb();
  const exams: PublicExam[] = db.exams
    .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED")
    .sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime())
    .map((exam) => {
      const qs = db.questions.filter((q) => q.examId === exam.id);
      const totalMarks = qs.reduce((sum, q) => sum + q.marks, 0);
      const registeredCount = db.registrations.filter((r) => r.examId === exam.id).length;
      return {
        ...exam,
        questionCount: qs.length,
        totalMarks,
        registeredCount,
      };
    });

  const publishedExams = db.exams.filter((e) => e.resultsPublished).map((e) => {
    const topper = db.results.find((r) => r.examId === e.id && r.rank === 1);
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

  const totalStudents = db.users.filter((u) => u.role === "student").length;
  const approvedCount = db.registrations.filter((r) => r.status === "APPROVED").length;

  // Never expose raw Admin UPI ID to public clients
  const { upiId: _hiddenUpiId, ...publicSettings } = db.settings;
  void _hiddenUpiId;

  return jsonNoStore({
    settings: publicSettings,
    exams,
    publishedToppers: publishedExams,
    stats: {
      totalExams: exams.length,
      totalStudents,
      approvedCount,
      topperPrizeAmount: db.settings.topperPrizeAmount,
    },
  });
}
