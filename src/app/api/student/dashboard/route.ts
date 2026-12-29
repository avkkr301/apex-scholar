import { NextResponse } from "next/server";
import {
  getSettings,
  getUserById,
  listAttempts,
  listExams,
  listQuestionStatsByExam,
  listRegistrations,
  listResults,
  listToppersByExam,
} from "@/lib/repo";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { getUserWalletSummary } from "@/lib/wallet";
import { generateUpiQrDataUrl, resolveUpiAmount } from "@/lib/upi";

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    // Immediately short-circuit non-student roles (no student data fetched for teachers/admins!)
    const earlyUser = await getUserById(session.userId);
    if (!earlyUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    if (earlyUser.role === "admin") {
      return jsonNoStore({ user: earlyUser, redirectTo: "/admin" });
    }
    if (earlyUser.role === "teacher") {
      return jsonNoStore({ user: earlyUser, redirectTo: "/teacher" });
    }

    const [settings, myRegs, allExams, myAttempts, myResults, walletSummary] =
      await Promise.all([
        getSettings(),
        listRegistrations({ userId: session.userId }),
        listExams(),
        listAttempts({ userId: session.userId, includeViolations: false }),
        listResults({ userId: session.userId }),
        getUserWalletSummary(session.userId).catch(() => null),
      ]);
    const user = earlyUser;

    const examMap = new Map(allExams.map((e) => [e.id, e]));
    const myExamIds = [...new Set(myRegs.map((r) => r.examId))];
    const publishedExamIds = [
      ...new Set(
        myResults
          .map((res) => res.examId)
          .filter((id) => Boolean(examMap.get(id)?.resultsPublished))
      ),
    ];

    // Fetch only tiny aggregated stats for this student's exams & toppers for their published results
    const [questionStats, toppersMap] = await Promise.all([
      listQuestionStatsByExam(myExamIds),
      listToppersByExam(publishedExamIds),
    ]);

    const myResultExamIds = new Set(
      myResults
        .filter((res) => Boolean(examMap.get(res.examId)?.resultsPublished))
        .map((res) => res.examId)
    );
    const attemptByRegId = new Map(myAttempts.map((a) => [a.registrationId, a]));

    const registrationsWithDetails = await Promise.all(
      myRegs.map(async (reg) => {
        const exam = examMap.get(reg.examId);
        const attempt = attemptByRegId.get(reg.id);
        const qStat = questionStats.get(reg.examId) ?? { count: 0, totalMarks: 0 };

        let payment = null;
        if (reg.status === "AWAITING_SCREENSHOT" || reg.status === "REJECTED") {
          const hasPromoDiscount = Boolean(reg.promoCode) || (reg.discountAmount ?? 0) > 0;
          const walletUsed = reg.walletAmountUsed ?? 0;
          const hasSplitOrDiscount = hasPromoDiscount || walletUsed > 0;
          const activeAmount = hasSplitOrDiscount
            ? reg.feeAmount
            : resolveUpiAmount(settings, reg.feeAmount);
          const note = `${settings.upiNotePrefix} ${reg.regNo}`;
          payment = {
            upiPayeeName: settings.upiPayeeName,
            amount: activeAmount,
            originalAmount: hasSplitOrDiscount ? reg.originalFee : undefined,
            discountAmount: hasPromoDiscount ? reg.discountAmount : undefined,
            promoCode: reg.promoCode,
            walletAmountUsed: walletUsed > 0 ? walletUsed : undefined,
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
                questionCount: qStat.count,
                totalMarks: qStat.totalMarks,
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
                violationCount: attempt.tabSwitchCount,
              }
            : null,
          resultAvailable: myResultExamIds.has(reg.examId),
          payment,
        };
      })
    );

    const myPublishedResults = myResults
      .filter((res) => Boolean(examMap.get(res.examId)?.resultsPublished))
      .sort((a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime())
      .map((res) => {
        const exam = examMap.get(res.examId);
        const topper = toppersMap.get(res.examId);
        return {
          ...res,
          examTitle: exam?.title ?? "Exam",
          examCode: exam?.code ?? "",
          examDate: exam?.examDate ?? "",
          prizeAmount: exam?.prizeAmount ?? 10000,
          prizeTiers: exam?.prizeTiers,
          topperName: topper?.studentName ?? null,
          topperScore: topper?.score ?? null,
        };
      });

    const registeredExamIds = new Set(myExamIds);
    const availableExams = allExams
      .filter((e) => e.status !== "ARCHIVED" && !registeredExamIds.has(e.id))
      .map((e) => ({
        ...e,
        // Never leak actual uploaded QP count to students before the exam
        questionCount: e.plannedQuestions ?? 0,
        totalMarks: e.plannedMarks ?? 0,
      }));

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
      walletAvailableBalance: walletSummary?.tableReady
        ? walletSummary.availableBalance
        : 0,
      walletTableReady: Boolean(walletSummary?.tableReady),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard." },
      { status: 500 }
    );
  }
}
