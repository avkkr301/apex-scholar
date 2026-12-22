import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { deleteExam, updateExam } from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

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
    const exam = await updateExam(id, parsed.data);
    if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });
    revalidatePath("/");
    return jsonNoStore({ exam });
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
