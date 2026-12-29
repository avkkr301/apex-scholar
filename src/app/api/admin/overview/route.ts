import {
  countNewContactMessages,
  getAuthUsersStatusMap,
  getSettings,
  listAttempts,
  listExams,
  listQuestions,
  listRegistrations,
  listResults,
  listUsers,
} from "@/lib/repo";
import {
  countPendingTopups,
  countPendingWithdrawals,
  getCrossTableUtrConflicts,
} from "@/lib/wallet";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";
import { buildUpiUri, generateUpiQrDataUrl } from "@/lib/upi";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const [
      settings,
      allExams,
      allQuestions,
      allRegs,
      allAttempts,
      allResults,
      allUsers,
      authStatusMap,
      newMessagesCount,
      pendingWithdrawalsCount,
      pendingTopupsCount,
      utrConflicts,
    ] = await Promise.all([
      getSettings(),
      listExams(),
      listQuestions(),
      listRegistrations(),
      listAttempts(),
      listResults(),
      listUsers(),
      getAuthUsersStatusMap(),
      countNewContactMessages(),
      countPendingWithdrawals(),
      countPendingTopups(),
      getCrossTableUtrConflicts().catch(() => ({})),
    ]);

    const exams = allExams
      .map((exam) => {
        const qs = allQuestions.filter((q) => q.examId === exam.id);
        const regs = allRegs.filter((r) => r.examId === exam.id);
        const attempts = allAttempts.filter((a) => a.examId === exam.id);
        const submittedAttempts = attempts.filter((a) => a.status !== "IN_PROGRESS");
        const results = allResults.filter((r) => r.examId === exam.id);
        const uniqueMarks = Array.from(new Set(qs.map((q) => q.marks)));
        const marksPerQuestion = uniqueMarks.length === 1 ? uniqueMarks[0] : qs[0]?.marks ?? null;
        const hasMixedMarks = uniqueMarks.length > 1;
        return {
          ...exam,
          questionCount: qs.length,
          totalMarks: Number(qs.reduce((s, q) => s + q.marks, 0).toFixed(2)),
          marksPerQuestion,
          hasMixedMarks,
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
    const attemptByRegId = new Map(allAttempts.map((a) => [a.registrationId, a]));

    const registrations = allRegs
      .map((reg) => {
        const student = userMap.get(reg.userId) ?? null;
        const exam = examMap.get(reg.examId);
        const attempt = attemptByRegId.get(reg.id);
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

    const studentUsers = allUsers.filter((u) => u.role === "student");
    const students = studentUsers.map((student) => {
      const authStatus = authStatusMap.get(student.id);
      const myRegs = allRegs.filter((r) => r.userId === student.id);
      const myAttempts = allAttempts.filter((a) => a.userId === student.id);
      const myResults = allResults.filter((r) => r.userId === student.id);

      const bestRank =
        myResults.length > 0 ? Math.min(...myResults.map((r) => r.rank)) : null;
      const avgAccuracy =
        myResults.length > 0
          ? Math.round(
              myResults.reduce((s, r) => s + r.accuracy, 0) / myResults.length
            )
          : null;
      const totalFeePaid = myRegs
        .filter((r) => r.status === "APPROVED")
        .reduce((sum, r) => sum + r.feeAmount, 0);

      const regDetails = myRegs
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((r) => {
          const exam = examMap.get(r.examId);
          const attempt = attemptByRegId.get(r.id);
          const res = myResults.find((x) => x.examId === r.examId);
          return {
            id: r.id,
            regNo: r.regNo,
            examCode: exam?.code ?? "",
            examTitle: exam?.title ?? "Deleted Exam",
            status: r.status,
            feeAmount: r.feeAmount,
            utrNumber: r.utrNumber ?? null,
            createdAt: r.createdAt,
            attemptStatus: attempt?.status ?? null,
            tabSwitchCount: attempt?.tabSwitchCount ?? 0,
            score: res?.score ?? null,
            totalMarks: res?.totalMarks ?? null,
            accuracy: res?.accuracy ?? null,
            rank: res?.rank ?? null,
            passed: res?.passed ?? null,
          };
        });

      return {
        ...student,
        isActive: authStatus?.isActive ?? true,
        bannedUntil: authStatus?.bannedUntil ?? null,
        lastSignInAt: authStatus?.lastSignInAt ?? null,
        appliedCount: myRegs.length,
        approvedCount: myRegs.filter((r) => r.status === "APPROVED").length,
        pendingCount: myRegs.filter((r) => r.status === "PENDING_APPROVAL").length,
        rejectedCount: myRegs.filter((r) => r.status === "REJECTED").length,
        attemptedCount: myAttempts.filter((a) => a.status !== "IN_PROGRESS").length,
        publishedResultCount: myResults.length,
        totalFeePaid,
        bestRank,
        avgAccuracy,
        registrations: regDetails,
      };
    });

    const activeStudents = students.filter((s) => s.isActive).length;
    const disabledStudents = students.length - activeStudents;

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
      totalStudents: students.length,
      activeStudents,
      disabledStudents,
      totalRegistrations: allRegs.length,
      awaitingScreenshot: allRegs.filter((r) => r.status === "AWAITING_SCREENSHOT").length,
      pendingApproval: allRegs.filter((r) => r.status === "PENDING_APPROVAL").length,
      approved: allRegs.filter((r) => r.status === "APPROVED").length,
      rejected: allRegs.filter((r) => r.status === "REJECTED").length,
      totalExams: allExams.length,
      liveExams: allExams.filter((e) => e.status === "LIVE").length,
      publishedExams: allExams.filter((e) => e.resultsPublished).length,
      newMessagesCount,
      pendingWithdrawalsCount,
      pendingTopupsCount,
      pendingWalletActionsCount: pendingWithdrawalsCount + pendingTopupsCount,
      revenueApproved: allRegs
        .filter((r) => r.status === "APPROVED")
        .reduce((sum, r) => sum + r.feeAmount + (r.walletAmountUsed ?? 0), 0),
    };

    return jsonNoStore({
      settings,
      upiPreview: { uri: upiPreviewUri, qrDataUrl: upiPreviewQr },
      stats,
      exams,
      registrations,
      students,
      utrConflicts,
    });
  } catch (err) {
    return jsonNoStore(
      { error: err instanceof Error ? err.message : "Failed to load admin overview." },
      { status: 500 }
    );
  }
}
