import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { deleteSampleLeaderboard, updateSampleLeaderboard } from "@/lib/repo";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const entrySchema = z.object({
  rank: z.number().int().min(1).max(10000),
  studentName: z.string().trim().min(1).max(100),
  college: z.string().trim().min(1).max(140),
  course: z.string().trim().max(100).optional(),
  score: z.number().min(0).max(100000),
  totalMarks: z.number().positive().max(100000),
  accuracy: z.number().min(0).max(100),
  timeTakenSeconds: z.number().int().min(1).max(86400),
});

const patchSchema = z.object({
  examId: z.string().trim().nullable().optional(),
  examCode: z.string().trim().min(2).max(30).optional(),
  examTitle: z.string().trim().min(3).max(150).optional(),
  examCategory: z.string().trim().min(2).max(80).optional(),
  examDate: z.string().trim().nullable().optional(),
  durationMinutes: z.number().int().min(1).max(300).optional(),
  totalMarks: z.number().positive().max(100000).optional(),
  visible: z.boolean().optional(),
  entries: z.array(entrySchema).max(50).optional(),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid sample ranking update." },
      { status: 400 }
    );
  }

  try {
    const item = await updateSampleLeaderboard(id, parsed.data);
    if (!item) {
      return NextResponse.json({ error: "Sample ranking not found." }, { status: 404 });
    }
    revalidatePath("/");
    return jsonNoStore({ item });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update sample ranking." },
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
    const ok = await deleteSampleLeaderboard(id);
    if (!ok) {
      return NextResponse.json({ error: "Sample ranking not found." }, { status: 404 });
    }
    revalidatePath("/");
    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete sample ranking." },
      { status: 500 }
    );
  }
}
