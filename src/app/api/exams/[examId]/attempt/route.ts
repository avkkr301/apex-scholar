import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAttempt, getExamById, listQuestions, listRegistrations } from "@/lib/repo";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { mapAttempt } from "@/lib/mappers";
import type { AttemptStatus, SafeQuestion, ViolationType } from "@/lib/types";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { examId } = await context.params;
  try {
    const exam = await getExamById(examId);
    if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });

    const regs = await listRegistrations({ userId: session.userId, examId });
    const reg = regs[0];
    if (!reg) {
      return NextResponse.json({ error: "You are not registered for this exam." }, { status: 403 });
    }
    if (reg.status !== "APPROVED") {
      return NextResponse.json(
        {
          error:
            "Your payment has not been approved by the admin yet. Only approved students can enter this exam.",
        },
        { status: 403 }
      );
    }

    const examQuestions = await listQuestions(examId);
    if (examQuestions.length === 0) {
      return NextResponse.json(
        { error: "Questions for this exam have not been published by the admin yet." },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    let attempt = await getAttempt(examId, session.userId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (attempt) {
      if (
        attempt.status === "IN_PROGRESS" &&
        new Date(attempt.expiresAt).getTime() <= nowMs
      ) {
        attempt.status = "AUTO_SUBMITTED_TIME";
        attempt.submittedAt = attempt.expiresAt;
        await sb
          .from("exam_attempts")
          .update({ status: "AUTO_SUBMITTED_TIME", submitted_at: attempt.expiresAt })
          .eq("id", attempt.id);
      }
    } else {
      if (exam.status !== "LIVE") {
        return NextResponse.json(
          {
            error:
              exam.status === "UPCOMING"
                ? "This exam is not live yet. Please wait for the admin to open the exam."
                : "This exam has already ended.",
          },
          { status: 400 }
        );
      }

      const orderIds = exam.shuffleQuestions
        ? shuffle(examQuestions.map((q) => q.id))
        : examQuestions.map((q) => q.id);
      const expiresAt = new Date(nowMs + exam.durationMinutes * 60 * 1000).toISOString();

      const { data: created, error: createErr } = await sb
        .from("exam_attempts")
        .insert({
          exam_id: examId,
          user_id: session.userId,
          registration_id: reg.id,
          reg_no: reg.regNo,
          question_order: orderIds,
          answers: {},
          marked_for_review: [],
          started_at: nowIso,
          expires_at: expiresAt,
          status: "IN_PROGRESS",
          tab_switch_count: 0,
        })
        .select("*")
        .single();
      if (createErr) throw new Error(createErr.message);
      attempt = mapAttempt(created, []);
    }

    // STRICTLY strip correctOption & explanation so answers can NEVER leak during an exam!
    const questionMap = new Map(examQuestions.map((q) => [q.id, q]));
    const orderedSafeQuestions: SafeQuestion[] = attempt.questionOrder
      .map((id) => questionMap.get(id))
      .filter((q): q is NonNullable<typeof q> => Boolean(q))
      .map((q) => ({
        id: q.id,
        examId: q.examId,
        text: q.text,
        options: q.options,
        marks: q.marks,
        order: q.order,
        createdAt: q.createdAt,
      }));

    return jsonNoStore({
      exam: {
        id: exam.id,
        code: exam.code,
        title: exam.title,
        category: exam.category,
        durationMinutes: exam.durationMinutes,
        prizeAmount: exam.prizeAmount,
        negativeMarks: exam.negativeMarks,
        maxTabSwitches: exam.maxTabSwitches,
        instructions: exam.instructions,
        status: exam.status,
        resultsPublished: exam.resultsPublished,
      },
      attempt: {
        id: attempt.id,
        regNo: attempt.regNo,
        startedAt: attempt.startedAt,
        expiresAt: attempt.expiresAt,
        submittedAt: attempt.submittedAt,
        status: attempt.status,
        answers: attempt.answers,
        markedForReview: attempt.markedForReview,
        tabSwitchCount: attempt.tabSwitchCount,
        violationCount: attempt.violations.length,
      },
      questions: orderedSafeQuestions,
      serverNow: nowIso,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load exam session." },
      { status: 500 }
    );
  }
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save_answer"),
    questionId: z.string().min(1),
    option: z.enum(["A", "B", "C", "D"]).nullable(),
  }),
  z.object({
    action: z.literal("toggle_review"),
    questionId: z.string().min(1),
    marked: z.boolean(),
  }),
  z.object({
    action: z.literal("log_violation"),
    type: z.enum([
      "TAB_SWITCH",
      "WINDOW_BLUR",
      "FULLSCREEN_EXIT",
      "SHORTCUT_BLOCKED",
      "CONTEXT_MENU",
      "COPY_PASTE",
      "SPLIT_SCREEN",
      "DEVTOOLS_DETECTED",
    ]),
    detail: z.string().max(200),
    countsAsStrike: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("submit"),
    reason: z.enum(["MANUAL", "TIME_UP", "CHEAT"]).optional(),
  }),
]);

const STRIKE_TYPES = new Set<ViolationType>([
  "TAB_SWITCH",
  "WINDOW_BLUR",
  "FULLSCREEN_EXIT",
  "SPLIT_SCREEN",
  "DEVTOOLS_DETECTED",
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { examId } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid exam action." }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const [exam, attempt] = await Promise.all([
      getExamById(examId),
      getAttempt(examId, session.userId),
    ]);
    if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });
    if (!attempt) return NextResponse.json({ error: "No active exam attempt found." }, { status: 404 });

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (
      attempt.status === "IN_PROGRESS" &&
      new Date(attempt.expiresAt).getTime() <= nowMs
    ) {
      await sb
        .from("exam_attempts")
        .update({ status: "AUTO_SUBMITTED_TIME", submitted_at: attempt.expiresAt })
        .eq("id", attempt.id);
      return jsonNoStore({
        ok: true,
        autoSubmitted: true,
        status: "AUTO_SUBMITTED_TIME",
        submittedAt: attempt.expiresAt,
        tabSwitchCount: attempt.tabSwitchCount,
        maxTabSwitches: exam.maxTabSwitches,
      });
    }

    if (attempt.status !== "IN_PROGRESS") {
      return jsonNoStore({
        ok: true,
        autoSubmitted: true,
        status: attempt.status,
        submittedAt: attempt.submittedAt,
        tabSwitchCount: attempt.tabSwitchCount,
        maxTabSwitches: exam.maxTabSwitches,
      });
    }

    const payload = parsed.data;

    if (payload.action === "save_answer") {
      if (attempt.questionOrder.includes(payload.questionId)) {
        const nextAnswers = { ...attempt.answers, [payload.questionId]: payload.option };
        await sb
          .from("exam_attempts")
          .update({ answers: nextAnswers })
          .eq("id", attempt.id);
      }
      return jsonNoStore({ ok: true, status: attempt.status });
    }

    if (payload.action === "toggle_review") {
      const set = new Set(attempt.markedForReview);
      if (payload.marked) set.add(payload.questionId);
      else set.delete(payload.questionId);
      const nextMarked = Array.from(set);
      await sb
        .from("exam_attempts")
        .update({ marked_for_review: nextMarked })
        .eq("id", attempt.id);
      return jsonNoStore({ ok: true, markedForReview: nextMarked });
    }

    if (payload.action === "log_violation") {
      const isStrike = payload.countsAsStrike ?? STRIKE_TYPES.has(payload.type);
      await sb.from("attempt_violations").insert({
        attempt_id: attempt.id,
        type: payload.type,
        detail: payload.detail,
        counts_as_strike: isStrike,
      });

      let nextStrikes = attempt.tabSwitchCount;
      let nextStatus: AttemptStatus = attempt.status;
      let autoSubmitted = false;

      if (isStrike) {
        nextStrikes += 1;
        if (nextStrikes >= exam.maxTabSwitches) {
          nextStatus = "AUTO_SUBMITTED_CHEAT";
          autoSubmitted = true;
        }
        await sb
          .from("exam_attempts")
          .update({
            tab_switch_count: nextStrikes,
            status: nextStatus,
            submitted_at: autoSubmitted ? nowIso : null,
          })
          .eq("id", attempt.id);
      }

      return jsonNoStore({
        ok: true,
        autoSubmitted,
        status: nextStatus,
        tabSwitchCount: nextStrikes,
        maxTabSwitches: exam.maxTabSwitches,
        violationCount: attempt.violations.length + 1,
      });
    }

    if (payload.action === "submit") {
      const nextStatus =
        payload.reason === "TIME_UP"
          ? "AUTO_SUBMITTED_TIME"
          : payload.reason === "CHEAT"
            ? "AUTO_SUBMITTED_CHEAT"
            : "SUBMITTED";
      await sb
        .from("exam_attempts")
        .update({ status: nextStatus, submitted_at: nowIso })
        .eq("id", attempt.id);
      return jsonNoStore({
        ok: true,
        autoSubmitted: payload.reason !== "MANUAL",
        status: nextStatus,
        submittedAt: nowIso,
      });
    }

    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save exam action." },
      { status: 500 }
    );
  }
}
