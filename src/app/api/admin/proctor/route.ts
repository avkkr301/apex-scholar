import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getExamById, listAttempts, listQuestions, listUsers } from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

export async function GET(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const url = new URL(req.url);
    const examId = url.searchParams.get("examId")?.trim() || undefined;

    const [attempts, users, qs] = await Promise.all([
      listAttempts(examId ? { examId } : undefined),
      listUsers(),
      examId ? listQuestions(examId) : Promise.resolve([]),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));
    const nowMs = Date.now();

    const rows = attempts
      .map((a) => {
        const student = userMap.get(a.userId);
        const answeredCount = Object.values(a.answers).filter(Boolean).length;
        const totalQuestions = a.questionOrder.length || qs.length;
        const remainingSeconds =
          a.status === "IN_PROGRESS"
            ? Math.max(0, Math.floor((new Date(a.expiresAt).getTime() - nowMs) / 1000))
            : 0;
        return {
          id: a.id,
          examId: a.examId,
          userId: a.userId,
          regNo: a.regNo,
          studentName: student?.name ?? "Unknown Student",
          college: student?.college ?? "—",
          email: student?.email ?? "",
          status: a.status,
          answeredCount,
          totalQuestions,
          markedCount: a.markedForReview.length,
          startedAt: a.startedAt,
          expiresAt: a.expiresAt,
          submittedAt: a.submittedAt ?? null,
          remainingSeconds,
          tabSwitchCount: a.tabSwitchCount,
          violationCount: a.violations.length,
          violations: a.violations.slice(-15).reverse(),
        };
      })
      .sort((a, b) => {
        if (a.status === "IN_PROGRESS" && b.status !== "IN_PROGRESS") return -1;
        if (b.status === "IN_PROGRESS" && a.status !== "IN_PROGRESS") return 1;
        return new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime();
      });

    const exam = examId ? await getExamById(examId) : null;

    return jsonNoStore({
      serverNow: new Date(nowMs).toISOString(),
      maxTabSwitches: exam?.maxTabSwitches ?? 3,
      broadcastMessage: exam?.broadcastMessage ?? null,
      summary: {
        activeCount: rows.filter((r) => r.status === "IN_PROGRESS").length,
        submittedCount: rows.filter((r) => r.status !== "IN_PROGRESS").length,
        flaggedCount: rows.filter((r) => r.tabSwitchCount > 0).length,
      },
      attempts: rows,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load live proctor feed." },
      { status: 500 }
    );
  }
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    attemptId: z.string().min(1),
    action: z.literal("add_time"),
    minutes: z.number().int().min(1).max(60),
  }),
  z.object({
    attemptId: z.string().min(1),
    action: z.literal("reset_strikes"),
  }),
  z.object({
    attemptId: z.string().min(1),
    action: z.literal("force_submit"),
  }),
  z.object({
    examId: z.string().min(1),
    action: z.literal("broadcast"),
    message: z.string().trim().max(240),
  }),
]);

export async function PATCH(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid proctor action." }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();

    if (parsed.data.action === "broadcast") {
      const msg = parsed.data.message.trim() || null;
      const { error: bErr } = await sb
        .from("exams")
        .update({ broadcast_message: msg, updated_at: new Date().toISOString() })
        .eq("id", parsed.data.examId);
      if (bErr) {
        if (bErr.message.includes("broadcast_message")) {
          return NextResponse.json(
            {
              error:
                "Run the 1-line SQL migration to add exams.broadcast_message before sending live broadcasts.",
            },
            { status: 400 }
          );
        }
        throw new Error(bErr.message);
      }
      return jsonNoStore({ ok: true, broadcastMessage: msg });
    }

    const { data: attempt, error: findErr } = await sb
      .from("exam_attempts")
      .select("*")
      .eq("id", parsed.data.attemptId)
      .maybeSingle();

    if (findErr) throw new Error(findErr.message);
    if (!attempt) {
      return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
    }

    if (parsed.data.action === "add_time") {
      const baseMs = Math.max(Date.now(), new Date(String(attempt.expires_at)).getTime());
      const nextExpiresAt = new Date(baseMs + parsed.data.minutes * 60 * 1000).toISOString();
      const { error: updErr } = await sb
        .from("exam_attempts")
        .update({ expires_at: nextExpiresAt })
        .eq("id", attempt.id);
      if (updErr) throw new Error(updErr.message);
      return jsonNoStore({ ok: true, expiresAt: nextExpiresAt });
    }

    if (parsed.data.action === "reset_strikes") {
      const { error: updErr } = await sb
        .from("exam_attempts")
        .update({ tab_switch_count: 0 })
        .eq("id", attempt.id);
      if (updErr) throw new Error(updErr.message);
      return jsonNoStore({ ok: true, tabSwitchCount: 0 });
    }

    if (parsed.data.action === "force_submit") {
      const nowIso = new Date().toISOString();
      const { error: updErr } = await sb
        .from("exam_attempts")
        .update({ status: "AUTO_SUBMITTED_CHEAT", submitted_at: nowIso })
        .eq("id", attempt.id);
      if (updErr) throw new Error(updErr.message);
      return jsonNoStore({ ok: true, status: "AUTO_SUBMITTED_CHEAT", submittedAt: nowIso });
    }

    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Proctor action failed." },
      { status: 500 }
    );
  }
}
