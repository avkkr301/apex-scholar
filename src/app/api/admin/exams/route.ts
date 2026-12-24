import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { copyQuestionsFromExam, createExam } from "@/lib/repo";
import { buildPrizeSummary, getPrizeStats, normalizePrizeTiers } from "@/lib/prizes";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const prizeTierSchema = z.object({
  rankFrom: z.number().int().min(1).max(100000),
  rankTo: z.number().int().min(1).max(100000),
  amount: z.number().min(0).max(10000000),
  label: z.string().trim().max(80).optional(),
});

const examSchema = z.object({
  code: z.string().trim().min(2).max(20),
  title: z.string().trim().min(3).max(150),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(5).max(800),
  examDate: z.string().trim().min(4),
  durationMinutes: z.number().int().min(1).max(300),
  fee: z.number().min(0).max(50000),
  prizeAmount: z.number().min(0).max(10000000),
  prizeDetails: z.string().trim().max(300),
  prizeTiers: z.array(prizeTierSchema).max(50).optional(),
  negativeMarks: z.number().min(0).max(10),
  passingPercentage: z.number().min(0).max(100),
  maxTabSwitches: z.number().int().min(1).max(10),
  plannedQuestions: z.number().int().min(0).max(500).nullable().optional(),
  plannedMarks: z.number().min(0).max(5000).nullable().optional(),
  shuffleQuestions: z.boolean(),
  instructions: z.array(z.string().trim().min(1).max(300)).default([]),
  status: z.enum(["UPCOMING", "LIVE", "COMPLETED", "ARCHIVED"]).default("UPCOMING"),
  featured: z.boolean().default(true),
  visibleOnLanding: z.boolean().default(true),
  copyFromExamId: z.string().trim().optional().nullable(),
  marksPerQuestion: z.number().positive().max(100).nullable().optional(),
});

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = examSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid exam details" },
      { status: 400 }
    );
  }

  try {
    const { copyFromExamId, marksPerQuestion, prizeTiers, ...rest } = parsed.data;
    const normalizedTiers =
      prizeTiers && prizeTiers.length > 0
        ? normalizePrizeTiers(prizeTiers, rest.prizeAmount)
        : undefined;
    const prizeStats = normalizedTiers
      ? getPrizeStats(normalizedTiers, rest.prizeAmount)
      : null;
    const examInput = {
      ...rest,
      prizeAmount: prizeStats ? prizeStats.rankOnePrize : rest.prizeAmount,
      prizeDetails:
        rest.prizeDetails.trim() ||
        (normalizedTiers ? buildPrizeSummary(normalizedTiers, rest.prizeAmount) : ""),
      prizeTiers: normalizedTiers,
    };
    const exam = await createExam(examInput);
    let copiedCount = 0;
    if (copyFromExamId) {
      const copied = await copyQuestionsFromExam(copyFromExamId, exam.id, {
        mode: "append",
        marksOverride:
          marksPerQuestion && marksPerQuestion > 0 ? marksPerQuestion : undefined,
      });
      copiedCount = copied.length;
    }
    revalidatePath("/");
    return jsonNoStore({ exam, copiedCount }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create exam." },
      { status: 500 }
    );
  }
}
