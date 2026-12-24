import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { deleteExam, updateAllQuestionsMarks, updateExam } from "@/lib/repo";
import { buildPrizeSummary, getPrizeStats, normalizePrizeTiers } from "@/lib/prizes";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const prizeTierSchema = z.object({
  rankFrom: z.number().int().min(1).max(100000),
  rankTo: z.number().int().min(1).max(100000),
  amount: z.number().min(0).max(10000000),
  label: z.string().trim().max(80).optional(),
});

const updateExamSchema = z.object({
  code: z.string().trim().min(2).max(20).optional(),
  title: z.string().trim().min(3).max(150).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().min(5).max(800).optional(),
  examDate: z.string().trim().min(4).optional(),
  durationMinutes: z.number().int().min(1).max(300).optional(),
  fee: z.number().min(0).max(50000).optional(),
  prizeAmount: z.number().min(0).max(10000000).optional(),
  prizeDetails: z.string().trim().max(300).optional(),
  prizeTiers: z.array(prizeTierSchema).max(50).optional(),
  negativeMarks: z.number().min(0).max(10).optional(),
  passingPercentage: z.number().min(0).max(100).optional(),
  maxTabSwitches: z.number().int().min(1).max(10).optional(),
  plannedQuestions: z.number().int().min(0).max(500).nullable().optional(),
  plannedMarks: z.number().min(0).max(5000).nullable().optional(),
  shuffleQuestions: z.boolean().optional(),
  instructions: z.array(z.string().trim().min(1).max(300)).optional(),
  status: z.enum(["UPCOMING", "LIVE", "COMPLETED", "ARCHIVED"]).optional(),
  featured: z.boolean().optional(),
  visibleOnLanding: z.boolean().optional(),
  marksPerQuestion: z.number().positive().max(100).nullable().optional(),
  applyMarksToAll: z.boolean().optional(),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updateExamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid exam update" },
      { status: 400 }
    );
  }

  try {
    const { marksPerQuestion, applyMarksToAll, prizeTiers, ...examPatch } = parsed.data;
    const normalizedTiers =
      prizeTiers && prizeTiers.length > 0
        ? normalizePrizeTiers(prizeTiers, examPatch.prizeAmount ?? 0)
        : undefined;
    if (normalizedTiers) {
      const stats = getPrizeStats(normalizedTiers, examPatch.prizeAmount ?? 0);
      examPatch.prizeAmount = stats.rankOnePrize;
      if (examPatch.prizeDetails === undefined || examPatch.prizeDetails.trim() === "") {
        examPatch.prizeDetails = buildPrizeSummary(normalizedTiers, stats.rankOnePrize);
      }
    }
    const exam = await updateExam(id, {
      ...examPatch,
      ...(normalizedTiers ? { prizeTiers: normalizedTiers } : {}),
    });
    if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });
    let updatedMarksCount = 0;
    if (applyMarksToAll && marksPerQuestion && marksPerQuestion > 0) {
      const res = await updateAllQuestionsMarks(id, marksPerQuestion);
      updatedMarksCount = res.updatedCount;
    }
    revalidatePath("/");
    return jsonNoStore({ exam, updatedMarksCount });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update exam." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  try {
    const ok = await deleteExam(id);
    if (!ok) return NextResponse.json({ error: "Exam not found" }, { status: 404 });
    revalidatePath("/");
    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete exam." },
      { status: 500 }
    );
  }
}
