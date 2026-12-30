import {
  listContactMessagesByUser,
  listExams,
  listRegistrations,
  listResults,
} from "@/lib/repo";
import { getUserWalletSummary } from "@/lib/wallet";
import { getSupabaseAdmin } from "@/lib/supabase";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";

export interface StudentNotification {
  id: string;
  type:
    | "approved"
    | "rejected"
    | "result"
    | "reply"
    | "wallet_credit"
    | "withdrawal_approved"
    | "withdrawal_rejected"
    | "broadcast";
  title: string;
  body: string;
  href: string;
  timestamp: string;
}

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const [regs, exams, results, tickets, wallet] = await Promise.all([
      listRegistrations({ userId: session.userId }),
      listExams(),
      listResults({ userId: session.userId }),
      listContactMessagesByUser(session.userId),
      getUserWalletSummary(session.userId).catch(() => null),
    ]);

    const examMap = new Map(exams.map((e) => [e.id, e]));
    const items: StudentNotification[] = [];

    for (const reg of regs) {
      const exam = examMap.get(reg.examId);
      const title = exam?.title ?? "Exam";
      if (reg.status === "APPROVED") {
        items.push({
          id: `reg-approved-${reg.id}`,
          type: "approved",
          title: `Seat Confirmed — ${exam?.code ?? reg.regNo}`,
          body: `Your registration (${reg.regNo}) for ${title} is approved and confirmed.`,
          href: "/dashboard?tab=applied",
          timestamp: reg.reviewedAt ?? reg.updatedAt ?? reg.createdAt,
        });
      } else if (reg.status === "REJECTED") {
        items.push({
          id: `reg-rejected-${reg.id}-${reg.updatedAt}`,
          type: "rejected",
          title: `Action Needed — ${exam?.code ?? reg.regNo}`,
          body: reg.rejectionReason
            ? `Payment proof rejected: ${reg.rejectionReason}`
            : `Please re-upload a clear payment screenshot for ${title}.`,
          href: "/dashboard?tab=applied",
          timestamp: reg.reviewedAt ?? reg.updatedAt ?? reg.createdAt,
        });
      }
    }

    for (const res of results) {
      const exam = examMap.get(res.examId);
      if (!exam?.resultsPublished) continue;
      items.push({
        id: `result-${res.id}`,
        type: "result",
        title: `Results Published — ${exam.code}`,
        body: `You ranked #${res.rank}/${res.totalParticipants} in ${exam.title} (${res.score}/${res.totalMarks}). View your scorecard & certificate!`,
        href: "/dashboard?tab=history",
        timestamp: res.generatedAt,
      });
    }

    for (const t of tickets) {
      if (!t.adminReply || !t.adminReply.trim()) continue;
      items.push({
        id: `reply-${t.ticketId}-${t.repliedAt ?? t.updatedAt}`,
        type: "reply",
        title: `Admin Reply — ${t.ticketId}`,
        body: `${t.subject}: ${t.adminReply.slice(0, 120)}${t.adminReply.length > 120 ? "…" : ""}`,
        href: "/contact",
        timestamp: t.repliedAt ?? t.updatedAt ?? t.createdAt,
      });
    }

    if (wallet?.tableReady) {
      for (const tx of wallet.transactions.slice(0, 10)) {
        if (tx.type !== "CREDIT") continue;
        items.push({
          id: `wallet-credit-${tx.id}`,
          type: "wallet_credit",
          title: `Wallet Credited — +₹${tx.amount.toLocaleString("en-IN")}`,
          body: tx.description,
          href: "/dashboard?tab=wallet",
          timestamp: tx.createdAt,
        });
      }
      for (const tp of (wallet.topups ?? []).slice(0, 10)) {
        if (tp.status === "REJECTED") {
          items.push({
            id: `topup-rejected-${tp.id}-${tp.updatedAt}`,
            type: "withdrawal_rejected",
            title: `Add Balance Rejected — ₹${tp.amount.toLocaleString("en-IN")}`,
            body: tp.rejectionReason
              ? `${tp.requestNo}: ${tp.rejectionReason} Please re-upload a clear screenshot.`
              : `${tp.requestNo} was rejected. Please re-upload payment proof in your wallet.`,
            href: "/dashboard?tab=wallet",
            timestamp: tp.reviewedAt ?? tp.updatedAt ?? tp.createdAt,
          });
        }
      }
      for (const wd of wallet.withdrawals.slice(0, 10)) {
        if (wd.status === "APPROVED") {
          items.push({
            id: `wd-approved-${wd.id}`,
            type: "withdrawal_approved",
            title: `Redemption Approved — ₹${wd.amount.toLocaleString("en-IN")}`,
            body: `Deducted from wallet (${wd.requestNo}) to ${wd.upiId}${wd.payoutUtr ? ` • UTR: ${wd.payoutUtr}` : ""}.`,
            href: "/dashboard?tab=wallet",
            timestamp: wd.reviewedAt ?? wd.updatedAt ?? wd.createdAt,
          });
        } else if (wd.status === "REJECTED") {
          items.push({
            id: `wd-rejected-${wd.id}-${wd.updatedAt}`,
            type: "withdrawal_rejected",
            title: `Redemption Rejected — ₹${wd.amount.toLocaleString("en-IN")}`,
            body: wd.adminNote
              ? `${wd.requestNo}: ${wd.adminNote} Amount stays in your wallet.`
              : `${wd.requestNo} was rejected. Your amount stays available in your wallet.`,
            href: "/dashboard?tab=wallet",
            timestamp: wd.reviewedAt ?? wd.updatedAt ?? wd.createdAt,
          });
        }
      }
    }

    // Admin in-app announcement blasts (platform-wide OR enrolled course)
    try {
      const sb = getSupabaseAdmin();
      const { data: enrRows } = await sb
        .from("course_enrollments")
        .select("course_id")
        .eq("user_id", session.userId)
        .eq("status", "APPROVED");
      const enrolledCourseIds = new Set((enrRows ?? []).map((e) => String(e.course_id)));

      const { data: blasts } = await sb
        .from("student_broadcasts")
        .select("id, title, message, href, target_course_id, created_at")
        .order("created_at", { ascending: false })
        .limit(10);

      for (const b of blasts ?? []) {
        const target = b.target_course_id ? String(b.target_course_id) : null;
        if (target && !enrolledCourseIds.has(target)) continue;
        items.push({
          id: `broadcast-${String(b.id)}`,
          type: "broadcast",
          title: String(b.title ?? "Announcement"),
          body: String(b.message ?? ""),
          href: String(b.href ?? "/dashboard"),
          timestamp: String(b.created_at ?? new Date().toISOString()),
        });
      }
    } catch {
      // non-fatal if student_broadcasts migration hasn't run yet
    }

    items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return jsonNoStore({
      notifications: items.slice(0, 20),
    });
  } catch (err) {
    return jsonNoStore(
      { error: err instanceof Error ? err.message : "Failed to load notifications." },
      { status: 500 }
    );
  }
}
