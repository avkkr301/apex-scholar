import { NextResponse } from "next/server";
import { readDb, sanitizeUser } from "@/lib/db";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { generateUpiQrDataUrl, resolveUpiAmount } from "@/lib/upi";

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  const db = readDb();
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const myRegs = db.registrations
    .filter((r) => r.userId === user.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const registrationsWithDetails = await Promise.all(
    myRegs.map(async (reg) => {
      const exam = db.exams.find((e) => e.id === reg.examId);
      const attempt = db.attempts.find((a) => a.registrationId === reg.id);
      const publishedResult =
        exam?.resultsPublished
          ? db.results.find((res) => res.examId === reg.examId && res.userId === user.id)
          : undefined;
      const questionCount = db.questions.filter((q) => q.examId === reg.examId).length;
      const totalMarks = db.questions
        .filter((q) => q.examId === reg.examId)
        .reduce((s, q) => s + q.marks, 0);

      let payment = null;
      if (reg.status === "AWAITING_SCREENSHOT" || reg.status === "REJECTED") {
        const activeAmount = resolveUpiAmount(db.settings, reg.feeAmount);
        const note = `${db.settings.upiNotePrefix} ${reg.regNo}`;
        payment = {
          upiPayeeName: db.settings.upiPayeeName,
          amount: activeAmount,
          note,
          qrDataUrl: await generateUpiQrDataUrl({
            upiId: db.settings.upiId,
            payeeName: db.settings.upiPayeeName,
            amount: activeAmount > 0 ? activeAmount : undefined,
            note,
          }),
        };
      }

      return {
        ...reg,
        exam: exam
          ? {
              ...exam,
              questionCount,
              totalMarks,
            }
          : null,
        attempt: attempt
          ? {
              id: attempt.id,
              status: attempt.status,
              startedAt: attempt.startedAt,
              expiresAt: attempt.expiresAt,
              submittedAt: attempt.submittedAt,
              tabSwitchCount: attempt.tabSwitchCount,
              violationCount: attempt.violations.length,
            }
          : null,
        resultAvailable: Boolean(publishedResult),
        payment,
      };
    })
  );

  // Permanent published results across ALL exams this student participated in
  const myPublishedResults = db.results
    .filter((res) => {
      if (res.userId !== user.id) return false;
      const exam = db.exams.find((e) => e.id === res.examId);
      return Boolean(exam?.resultsPublished);
    })
    .sort((a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime())
    .map((res) => {
      const exam = db.exams.find((e) => e.id === res.examId);
      const topper = db.results.find((r) => r.examId === res.examId && r.rank === 1);
      return {
        ...res,
        examTitle: exam?.title ?? "Exam",
        examCode: exam?.code ?? "",
        examDate: exam?.examDate ?? "",
        prizeAmount: exam?.prizeAmount ?? 10000,
        topperName: topper?.studentName ?? null,
        topperScore: topper?.score ?? null,
      };
    });

  // Exams student hasn't registered for yet
  const registeredExamIds = new Set(myRegs.map((r) => r.examId));
  const availableExams = db.exams
    .filter((e) => e.status !== "ARCHIVED" && !registeredExamIds.has(e.id))
    .map((e) => ({
      ...e,
      questionCount: db.questions.filter((q) => q.examId === e.id).length,
      totalMarks: db.questions
        .filter((q) => q.examId === e.id)
        .reduce((s, q) => s + q.marks, 0),
    }));

  return jsonNoStore({
    user: sanitizeUser(user),
    settings: {
      siteName: db.settings.siteName,
      upiPayeeName: db.settings.upiPayeeName,
      topperPrizeAmount: db.settings.topperPrizeAmount,
      contactEmail: db.settings.contactEmail,
    },
    registrations: registrationsWithDetails,
    // STRICT: Only approved registrations appear in approvedExams
    approvedExams: registrationsWithDetails.filter((r) => r.status === "APPROVED" && r.exam),
    results: myPublishedResults,
    availableExams,
  });
}
