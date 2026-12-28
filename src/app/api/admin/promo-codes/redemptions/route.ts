import { listExams, listRegistrations, listUsers } from "@/lib/repo";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

export async function GET(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const url = new URL(req.url);
    const filterCode = (url.searchParams.get("code") ?? "").trim().toUpperCase();
    const filterPromoId = (url.searchParams.get("promoId") ?? "").trim();

    const [allRegs, allUsers, allExams] = await Promise.all([
      listRegistrations(),
      listUsers(),
      listExams(),
    ]);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const examMap = new Map(allExams.map((e) => [e.id, e]));

    const redemptions = allRegs
      .filter((r) => Boolean(r.promoCode || r.promoCodeId))
      .filter((r) => (filterCode ? (r.promoCode ?? "").toUpperCase() === filterCode : true))
      .filter((r) => (filterPromoId ? r.promoCodeId === filterPromoId : true))
      .map((r) => {
        const student = userMap.get(r.userId);
        const exam = examMap.get(r.examId);
        return {
          regId: r.id,
          regNo: r.regNo,
          promoCode: (r.promoCode ?? "").toUpperCase(),
          promoCodeId: r.promoCodeId ?? null,
          studentName: student?.name ?? "Unknown Student",
          studentEmail: student?.email ?? "",
          studentMobile: student?.mobile ?? "",
          college: student?.college ?? "—",
          examId: r.examId,
          examCode: exam?.code ?? "—",
          examTitle: exam?.title ?? "Deleted Exam",
          originalFee: r.originalFee ?? r.feeAmount + (r.discountAmount ?? 0),
          discountAmount: r.discountAmount ?? 0,
          finalFee: r.feeAmount,
          status: r.status,
          redeemedAt: r.reviewedAt ?? r.createdAt,
          registeredAt: r.createdAt,
          updatedAt: r.updatedAt,
        };
      })
      .sort((a, b) => new Date(b.redeemedAt).getTime() - new Date(a.redeemedAt).getTime());

    const totalDiscountGiven = Number(
      redemptions.reduce((sum, r) => sum + (r.discountAmount || 0), 0).toFixed(2)
    );

    return jsonNoStore({
      redemptions,
      totalCount: redemptions.length,
      totalDiscountGiven,
    });
  } catch (err) {
    return jsonNoStore(
      { error: err instanceof Error ? err.message : "Failed to load promo redemptions." },
      { status: 500 }
    );
  }
}
