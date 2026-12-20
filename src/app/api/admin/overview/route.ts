import { readDb, sanitizeUser } from "@/lib/db";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";
import { buildUpiUri, generateUpiQrDataUrl } from "@/lib/upi";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const db = readDb();

  const exams = db.exams
    .map((exam) => {
      const qs = db.questions.filter((q) => q.examId === exam.id);
      const regs = db.registrations.filter((r) => r.examId === exam.id);
      const attempts = db.attempts.filter((a) => a.examId === exam.id);
      const submittedAttempts = attempts.filter((a) => a.status !== "IN_PROGRESS");
      const results = db.results.filter((r) => r.examId === exam.id);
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

  const registrations = db.registrations
    .map((reg) => {
      const student = db.users.find((u) => u.id === reg.userId);
      const exam = db.exams.find((e) => e.id === reg.examId);
      const attempt = db.attempts.find((a) => a.registrationId === reg.id);
      return {
        ...reg,
        student: student ? sanitizeUser(student) : null,
        examTitle: exam?.title ?? "Deleted Exam",
        examCode: exam?.code ?? "",
        attemptStatus: attempt?.status ?? null,
        tabSwitchCount: attempt?.tabSwitchCount ?? 0,
        violationCount: attempt?.violations.length ?? 0,
      };
    })
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const previewAmount =
    db.settings.upiAmountMode === "CUSTOM" && (db.settings.upiCustomAmount ?? 0) > 0
      ? db.settings.upiCustomAmount
      : undefined;
  const previewNote = `${db.settings.upiNotePrefix} PREVIEW`;
  const upiPreviewUri = buildUpiUri({
    upiId: db.settings.upiId,
    payeeName: db.settings.upiPayeeName,
    amount: previewAmount,
    note: previewNote,
  });
  const upiPreviewQr = await generateUpiQrDataUrl({
    upiId: db.settings.upiId,
    payeeName: db.settings.upiPayeeName,
    amount: previewAmount,
    note: previewNote,
  });

  const stats = {
    totalStudents: db.users.filter((u) => u.role === "student").length,
    totalRegistrations: db.registrations.length,
    awaitingScreenshot: db.registrations.filter((r) => r.status === "AWAITING_SCREENSHOT").length,
    pendingApproval: db.registrations.filter((r) => r.status === "PENDING_APPROVAL").length,
    approved: db.registrations.filter((r) => r.status === "APPROVED").length,
    rejected: db.registrations.filter((r) => r.status === "REJECTED").length,
    totalExams: db.exams.length,
    liveExams: db.exams.filter((e) => e.status === "LIVE").length,
    publishedExams: db.exams.filter((e) => e.resultsPublished).length,
    revenueApproved: db.registrations
      .filter((r) => r.status === "APPROVED")
      .reduce((sum, r) => sum + r.feeAmount, 0),
  };

  return jsonNoStore({
    settings: db.settings,
    upiPreview: { uri: upiPreviewUri, qrDataUrl: upiPreviewQr },
    stats,
    exams,
    registrations,
  });
}
