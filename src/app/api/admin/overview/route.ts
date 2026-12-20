import {
  getSettings,
  listAttempts,
  listExams,
  listQuestions,
  listRegistrations,
  listResults,
  listUsers,
} from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";
import { buildUpiUri, generateUpiQrDataUrl } from "@/lib/upi";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const [settings, allExams, allQuestions, allRegs, allAttempts, allResults, allUsers] =
      await Promise.all([
        getSettings(),
        listExams(),
        listQuestions(),
        listRegistrations(),
        listAttempts(),
        listResults(),
        listUsers(),
      ]);

    const exams = allExams
      .map((exam) => {
        const qs = allQuestions.filter((q) => q.examId === exam.id);
        const regs = allRegs.filter((r) => r.examId === exam.id);
        const attempts = allAttempts.filter((a) => a.examId === exam.id);
        const submittedAttempts = attempts.filter((a) => a.status !== "IN_PROGRESS");
        const results = allResults.filter((r) => r.examId === exam.id);
        return {
          ...exam,
          questionCount: qs.length,
          totalMarks: qs.reduce((s, q) => s + q.marks, 0),
          registrationCount: regs.length,
          approvedCount: regs.filter((r) => r.status === "APPROVED").length,
          pendingCount: regs.filter((r) => r.status === "PENDING_APPROVAL").length,
          submittedCount: submittedAttempts.length,
          generatedResultCount: results.length,
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const examMap = new Map(allExams.map((e) => [e.id, e]));

    const registrations = allRegs
      .map((reg) => {
        const student = userMap.get(reg.userId) ?? null;
        const exam = examMap.get(reg.examId);
        const attempt = allAttempts.find((a) => a.registrationId === reg.id);
        return {
          ...reg,
          student,
          examTitle: exam?.title ?? "Deleted Exam",
          examCode: exam?.code ?? "",
          attemptStatus: attempt?.status ?? null,
          tabSwitchCount: attempt?.tabSwitchCount ?? 0,
          violationCount: attempt?.violations.length ?? 0,
        };
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    const previewAmount =
      settings.upiAmountMode === "CUSTOM" && (settings.upiCustomAmount ?? 0) > 0
        ? settings.upiCustomAmount
        : undefined;
    const previewNote = `${settings.upiNotePrefix} PREVIEW`;
    const upiPreviewUri = buildUpiUri({
      upiId: settings.upiId,
      payeeName: settings.upiPayeeName,
      amount: previewAmount,
      note: previewNote,
    });
    const upiPreviewQr = await generateUpiQrDataUrl({
      upiId: settings.upiId,
      payeeName: settings.upiPayeeName,
      amount: previewAmount,
      note: previewNote,
    });

    const stats = {
      totalStudents: allUsers.filter((u) => u.role === "student").length,
      totalRegistrations: allRegs.length,
      awaitingScreenshot: allRegs.filter((r) => r.status === "AWAITING_SCREENSHOT").length,
      pendingApproval: allRegs.filter((r) => r.status === "PENDING_APPROVAL").length,
      approved: allRegs.filter((r) => r.status === "APPROVED").length,
      rejected: allRegs.filter((r) => r.status === "REJECTED").length,
      totalExams: allExams.length,
      liveExams: allExams.filter((e) => e.status === "LIVE").length,
      publishedExams: allExams.filter((e) => e.resultsPublished).length,
      revenueApproved: allRegs
        .filter((r) => r.status === "APPROVED")
        .reduce((sum, r) => sum + r.feeAmount, 0),
    };

    return jsonNoStore({
      settings,
      upiPreview: { uri: upiPreviewUri, qrDataUrl: upiPreviewQr },
      stats,
      exams,
      registrations,
    });
  } catch (err) {
    return jsonNoStore(
      { error: err instanceof Error ? err.message : "Failed to load admin overview." },
      { status: 500 }
    );
  }
}
