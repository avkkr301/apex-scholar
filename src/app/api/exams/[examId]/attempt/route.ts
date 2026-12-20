import { NextResponse } from "next/server";
import { z } from "zod";
import { generateId, mutateDb } from "@/lib/db";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import type { SafeQuestion, ViolationType } from "@/lib/types";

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

  const outcome = await mutateDb((db) => {
    const exam = db.exams.find((e) => e.id === examId);
    if (!exam) return { error: "Exam not found.", status: 404 as const };

    const reg = db.registrations.find(
      (r) => r.userId === session.userId && r.examId === examId
    );
    if (!reg) {
      return { error: "You are not registered for this exam.", status: 403 as const };
    }
    if (reg.status !== "APPROVED") {
      return {
        error:
          "Your payment has not been approved by the admin yet. Only approved students can enter this exam.",
        status: 403 as const,
      };
    }

    const examQuestions = db.questions
      .filter((q) => q.examId === examId)
      .sort((a, b) => a.order - b.order);

    if (examQuestions.length === 0) {
      return {
        error: "Questions for this exam have not been published by the admin yet.",
        status: 400 as const,
      };
    }

    let attempt = db.attempts.find(
      (a) => a.examId === examId && a.userId === session.userId
    );

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (attempt) {
      // Auto-expire if timer has passed
      if (
        attempt.status === "IN_PROGRESS" &&
        new Date(attempt.expiresAt).getTime() <= nowMs
      ) {
        attempt.status = "AUTO_SUBMITTED_TIME";
        attempt.submittedAt = attempt.expiresAt;
      }
    } else {
      if (exam.status !== "LIVE") {
        return {
          error:
            exam.status === "UPCOMING"
              ? "This exam is not live yet. Please wait for the admin to open the exam."
              : "This exam has already ended.",
          status: 400 as const,
        };
      }
      const orderIds = exam.shuffleQuestions
        ? shuffle(examQuestions.map((q) => q.id))
        : examQuestions.map((q) => q.id);
      const expiresAt = new Date(nowMs + exam.durationMinutes * 60 * 1000).toISOString();
      attempt = {
        id: generateId("att"),
        examId,
        userId: session.userId,
        registrationId: reg.id,
        regNo: reg.regNo,
        questionOrder: orderIds,
        answers: {},
        markedForReview: [],
        startedAt: nowIso,
        expiresAt,
        status: "IN_PROGRESS",
        tabSwitchCount: 0,
        violations: [],
      };
      db.attempts.push(attempt);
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

    return {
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
    };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  return jsonNoStore(outcome);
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

  const outcome = await mutateDb((db) => {
    const exam = db.exams.find((e) => e.id === examId);
    if (!exam) return { error: "Exam not found.", httpStatus: 404 as const };

    const attempt = db.attempts.find(
      (a) => a.examId === examId && a.userId === session.userId
    );
    if (!attempt) {
      return { error: "No active exam attempt found.", httpStatus: 404 as const };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (
      attempt.status === "IN_PROGRESS" &&
      new Date(attempt.expiresAt).getTime() <= nowMs
    ) {
      attempt.status = "AUTO_SUBMITTED_TIME";
      attempt.submittedAt = attempt.expiresAt;
    }

    if (attempt.status !== "IN_PROGRESS") {
      return {
        ok: true,
        autoSubmitted: true,
        status: attempt.status,
        submittedAt: attempt.submittedAt,
        tabSwitchCount: attempt.tabSwitchCount,
        maxTabSwitches: exam.maxTabSwitches,
      };
    }

    const payload = parsed.data;

    if (payload.action === "save_answer") {
      if (attempt.questionOrder.includes(payload.questionId)) {
        attempt.answers[payload.questionId] = payload.option;
      }
      return { ok: true, status: attempt.status };
    }

    if (payload.action === "toggle_review") {
      const set = new Set(attempt.markedForReview);
      if (payload.marked) set.add(payload.questionId);
      else set.delete(payload.questionId);
      attempt.markedForReview = Array.from(set);
      return { ok: true, markedForReview: attempt.markedForReview };
    }

    if (payload.action === "log_violation") {
      attempt.violations.push({
        type: payload.type,
        detail: payload.detail,
        timestamp: nowIso,
      });

      const isStrike = payload.countsAsStrike ?? STRIKE_TYPES.has(payload.type);
      if (isStrike) {
        attempt.tabSwitchCount += 1;
      }

      let autoSubmitted = false;
      if (attempt.tabSwitchCount >= exam.maxTabSwitches) {
        attempt.status = "AUTO_SUBMITTED_CHEAT";
        attempt.submittedAt = nowIso;
        autoSubmitted = true;
      }

      return {
        ok: true,
        autoSubmitted,
        status: attempt.status,
        tabSwitchCount: attempt.tabSwitchCount,
        maxTabSwitches: exam.maxTabSwitches,
        violationCount: attempt.violations.length,
      };
    }

    if (payload.action === "submit") {
      attempt.status =
        payload.reason === "TIME_UP"
          ? "AUTO_SUBMITTED_TIME"
          : payload.reason === "CHEAT"
            ? "AUTO_SUBMITTED_CHEAT"
            : "SUBMITTED";
      attempt.submittedAt = nowIso;
      return {
        ok: true,
        autoSubmitted: payload.reason !== "MANUAL",
        status: attempt.status,
        submittedAt: attempt.submittedAt,
      };
    }

    return { ok: true };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.httpStatus });
  }

  return jsonNoStore(outcome);
}
