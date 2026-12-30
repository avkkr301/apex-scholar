import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();
    const [
      { data: courses },
      { data: teachers },
      { data: classes },
      { data: enrollments },
      { data: modules },
      { data: resources },
      { data: feedback },
      { data: attendance },
    ] = await Promise.all([
      sb.from("courses").select("id, code, title, teacher_id, status, fee"),
      sb.from("profiles").select("id, name, subject_specialty").eq("role", "teacher"),
      sb.from("live_classes").select("id, title, course_id, teacher_id, status, duration_minutes, started_at, scheduled_at"),
      sb.from("course_enrollments").select("course_id, status, original_fee, wallet_amount_used, discount_amount, fee_amount"),
      sb.from("course_modules").select("course_id, status").then((r) => (r.error ? { data: [] } : r)),
      sb.from("course_resources").select("course_id, kind").then((r) => (r.error ? { data: [] } : r)),
      sb.from("live_class_feedback").select("teacher_id, course_id, rating").then((r) => (r.error ? { data: [] } : r)),
      sb.from("live_class_attendance").select("class_id, user_id").then((r) => (r.error ? { data: [] } : r)),
    ]);

    const cList = courses ?? [];
    const tList = teachers ?? [];
    const clsList = classes ?? [];
    const enrList = enrollments ?? [];
    const modList = (modules ?? []) as Array<{ course_id: string; status: string }>;
    const resList = (resources ?? []) as Array<{ course_id: string; kind: string }>;
    const fbList = (feedback ?? []) as Array<{ teacher_id: string | null; course_id: string | null; rating: number }>;
    const attList = (attendance ?? []) as Array<{ class_id: string; user_id: string }>;

    // Build course-level batch health & revenue breakdown
    const liveNow = clsList.filter((c) => c.status === "LIVE");
    const classCountByCourse = new Map<string, number>();
    const attByClass = new Map<string, number>();
    for (const a of attList) {
      attByClass.set(String(a.class_id), (attByClass.get(String(a.class_id)) ?? 0) + 1);
    }

    let totalGross = 0;
    let totalWallet = 0;
    let totalDiscount = 0;
    let totalNetUpi = 0;
    let totalApprovedStudents = 0;
    let totalPendingApprovals = 0;

    const batchHealth = cList.map((c) => {
      const cid = String(c.id);
      const cEnrs = enrList.filter((e) => String(e.course_id) === cid);
      const approved = cEnrs.filter((e) => e.status === "APPROVED");
      const pending = cEnrs.filter((e) => e.status === "PENDING_APPROVAL").length;

      let gross = 0;
      let walletUsed = 0;
      let discount = 0;
      let netUpi = 0;
      for (const e of approved) {
        const g = Number(e.original_fee ?? 0);
        const w = Number(e.wallet_amount_used ?? 0);
        const d = Number(e.discount_amount ?? 0);
        const f = Number(e.fee_amount ?? 0);
        gross += g;
        walletUsed += w;
        discount += d;
        netUpi += f;
      }
      totalGross += gross;
      totalWallet += walletUsed;
      totalDiscount += discount;
      totalNetUpi += netUpi;
      totalApprovedStudents += approved.length;
      totalPendingApprovals += pending;

      const cMods = modList.filter((m) => String(m.course_id) === cid);
      const doneMods = cMods.filter((m) => m.status === "COMPLETED").length;
      const syllabusPercent = cMods.length > 0 ? Math.round((doneMods / cMods.length) * 100) : 0;

      const cClasses = clsList.filter((cl) => String(cl.course_id ?? "") === cid && (cl.status === "LIVE" || cl.status === "ENDED"));
      classCountByCourse.set(cid, cClasses.length);
      const replayCount = resList.filter((r) => String(r.course_id) === cid && r.kind === "REPLAY").length;

      let avgAttendancePct = 0;
      if (cClasses.length > 0 && approved.length > 0) {
        const totalAttMarks = cClasses.reduce((s, cl) => s + (attByClass.get(String(cl.id)) ?? 0), 0);
        avgAttendancePct = Math.min(100, Math.round((totalAttMarks / (cClasses.length * approved.length)) * 100));
      }

      const teacherName = tList.find((t) => String(t.id) === String(c.teacher_id ?? ""))?.name ?? "Unassigned";

      return {
        courseId: cid,
        code: String(c.code ?? ""),
        title: String(c.title ?? ""),
        status: String(c.status ?? ""),
        teacherName: String(teacherName),
        enrolledCount: approved.length,
        pendingApprovals: pending,
        syllabusPercent,
        classesHeld: cClasses.length,
        replaysUploaded: replayCount,
        missingReplays: Math.max(0, cClasses.length - replayCount),
        avgAttendancePct,
        grossRevenue: Math.round(gross),
        walletUsed: Math.round(walletUsed),
        promoDiscount: Math.round(discount),
        netUpiCollected: Math.round(netUpi),
      };
    });

    // Build Teacher Performance Scorecard
    const teacherScorecard = tList.map((t) => {
      const tid = String(t.id);
      const assigned = cList.filter((c) => String(c.teacher_id ?? "") === tid);
      const held = clsList.filter((cl) => String(cl.teacher_id ?? "") === tid && (cl.status === "LIVE" || cl.status === "ENDED"));
      const totalMinutes = held.reduce((s, cl) => s + Number(cl.duration_minutes ?? 60), 0);
      const tFeedback = fbList.filter((f) => String(f.teacher_id ?? "") === tid);
      const avgRating =
        tFeedback.length > 0
          ? Number((tFeedback.reduce((s, f) => s + Number(f.rating ?? 0), 0) / tFeedback.length).toFixed(1))
          : null;
      const studentsCount = batchHealth
        .filter((b) => assigned.some((a) => String(a.id) === b.courseId))
        .reduce((s, b) => s + b.enrolledCount, 0);

      return {
        teacherId: tid,
        name: String(t.name ?? "Teacher"),
        specialty: t.subject_specialty ? String(t.subject_specialty) : "Faculty",
        assignedCourses: assigned.length,
        totalStudents: studentsCount,
        classesConducted: held.length,
        teachingHours: Number((totalMinutes / 60).toFixed(1)),
        avgRating,
        ratingCount: tFeedback.length,
      };
    });

    return jsonNoStore({
      controlTower: {
        activeCourses: cList.filter((c) => c.status === "ACTIVE" || c.status === "UPCOMING").length,
        liveNowCount: liveNow.length,
        liveNowSessions: liveNow.map((l) => ({
          id: String(l.id),
          title: String(l.title ?? "Live Class"),
        })),
        totalApprovedStudents,
        totalPendingApprovals,
        totalGrossRevenue: Math.round(totalGross),
        totalWalletUsed: Math.round(totalWallet),
        totalPromoDiscount: Math.round(totalDiscount),
        totalNetUpiCollected: Math.round(totalNetUpi),
        missingReplaysTotal: batchHealth.reduce((s, b) => s + b.missingReplays, 0),
      },
      batchHealth,
      teacherScorecard,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load course analytics." },
      { status: 500 }
    );
  }
}
