import { getSession } from "@/lib/session";
import {
  getUserById,
  listContactMessagesByUser,
  listExams,
  listRegistrations,
} from "@/lib/repo";
import { jsonNoStore } from "@/lib/auth-guards";

export async function GET() {
  const session = await getSession().catch(() => null);
  if (!session) {
    return jsonNoStore({ loggedIn: false, prefill: null, registrations: [], tickets: [] });
  }

  try {
    const [user, regs, exams, tickets] = await Promise.all([
      getUserById(session.userId),
      listRegistrations({ userId: session.userId }),
      listExams(),
      listContactMessagesByUser(session.userId),
    ]);

    const examMap = new Map(exams.map((e) => [e.id, e]));

    return jsonNoStore({
      loggedIn: true,
      prefill: user
        ? {
            name: user.name,
            mobile: user.mobile,
            latestRegNo: regs[0]?.regNo ?? "",
          }
        : null,
      registrations: regs.slice(0, 10).map((r) => ({
        regNo: r.regNo,
        examCode: examMap.get(r.examId)?.code ?? "",
        examTitle: examMap.get(r.examId)?.title ?? "Exam",
      })),
      tickets: tickets.map((t) => ({
        ticketId: t.ticketId,
        category: t.category,
        subject: t.subject,
        message: t.message,
        status: t.status,
        adminReply: t.adminReply ?? null,
        repliedAt: t.repliedAt ?? null,
        createdAt: t.createdAt,
      })),
    });
  } catch {
    return jsonNoStore({ loggedIn: false, prefill: null, registrations: [], tickets: [] });
  }
}
