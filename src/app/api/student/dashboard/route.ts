import { NextResponse } from "next/server";
import {
  getSettings,
  getUserById,
  listAttempts,
  listExams,
  listQuestions,
  listRegistrations,
  listResults,
} from "@/lib/repo";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { generateUpiQrDataUrl, resolveUpiAmount } from "@/lib/upi";

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const [user, settings, myRegs, allExams, allQuestions, myAttempts, allResults] =
      await Promise.all([
        getUserById(session.userId),
        getSettings(),
        listRegistrations({ userId: session.userId }),
        listExams(),
        listQuestions(),
        listAttempts({ userId: session.userId }),
        listResults(),
      ]);

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const examMap = new Map(allExams.map((e) => [e.id, e]));

    const registrationsWithDetails = await Promise.all(
      myRegs.map(async (reg) => {
        const exam = examMap.get(reg.examId);
        const attempt = myAttempts.find((a) => a.registrationId === reg.id);
        const publishedResult = exam?.resultsPublished
          ? allResults.find((res) => res.examId === reg.examId && res.userId === user.id)
          : undefined;
        const qs = allQuestions.filter((q) => q.examId === reg.examId);
        const totalMarks = qs.reduce((s, q) => s + q.marks, 0);

        let payment = null;
        if (reg.status === "AWAITING_SCREENSHOT" || reg.status === "REJECTED") {
          const activeAmount = resolveUpiAmount(settings, reg.feeAmount);
          const note = `${settings.upiNotePrefix} ${reg.regNo}`;
          payment = {
            upiPayeeName: settings.upiPayeeName,
            amount: activeAmount,
            note,
            qrDataUrl: await generateUpiQrDataUrl({
              upiId: settings.upiId,
              payeeName: settings.upiPayeeName,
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
                questionCount: qs.length,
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

    const myPublishedResults = allResults
      .filter((res) => {
        if (res.userId !== user.id) return false;
        const exam = examMap.get(res.examId);
        return Boolean(exam?.resultsPublished);
      })
      .sort((a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime())
      .map((res) => {
        const exam = examMap.get(res.examId);
        const topper = allResults.find((r) => r.examId === res.examId && r.rank === 1);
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

    const registeredExamIds = new Set(myRegs.map((r) => r.examId));
    const availableExams = allExams
      .filter((e) => e.status !== "ARCHIVED" && !registeredExamIds.has(e.id))
      .map((e) => {
        const qs = allQuestions.filter((q) => q.examId === e.id);
        return {
          ...e,
          questionCount: qs.length,
          totalMarks: qs.reduce((s, q) => s + q.marks, 0),
        };
      });

    return jsonNoStore({
      user,
      settings: {
        siteName: settings.siteName,
        upiPayeeName: settings.upiPayeeName,
        topperPrizeAmount: settings.topperPrizeAmount,
        contactEmail: settings.contactEmail,
      },
      registrations: registrationsWithDetails,
      approvedExams: registrationsWithDetails.filter((r) => r.status === "APPROVED" && r.exam),
      results: myPublishedResults,
      availableExams,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard." },
      { status: 500 }
    );
  }
}
