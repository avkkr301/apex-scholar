import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSampleLeaderboard, listSampleLeaderboards } from "@/lib/repo";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const entrySchema = z.object({
  rank: z.number().int().min(1).max(10000),
  studentName: z.string().trim().min(1, "Student name is required").max(100),
  college: z.string().trim().min(1, "College name is required").max(140),
  course: z.string().trim().max(100).optional(),
  score: z.number().min(0).max(100000),
  totalMarks: z.number().positive().max(100000),
  accuracy: z.number().min(0).max(100),
  timeTakenSeconds: z.number().int().min(1).max(86400),
});

const createSchema = z.object({
  examId: z.string().trim().nullable().optional(),
  examCode: z.string().trim().min(2).max(30),
  examTitle: z.string().trim().min(3).max(150),
  examCategory: z.string().trim().min(2).max(80).default("Mock Assessment"),
  examDate: z.string().trim().nullable().optional(),
  durationMinutes: z.number().int().min(1).max(300).default(60),
  totalMarks: z.number().positive().max(100000).default(100),
  visible: z.boolean().default(true),
  entries: z.array(entrySchema).max(50).default([]),
});

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const items = await listSampleLeaderboards();
    return jsonNoStore({ items });
  } catch (err) {
    return jsonNoStore(
      { error: err instanceof Error ? err.message : "Failed to load sample rankings." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid sample ranking payload." },
      { status: 400 }
    );
  }

  try {
    const item = await createSampleLeaderboard(parsed.data);
    revalidatePath("/");
    return jsonNoStore({ item }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create sample ranking.";
    if (msg.includes("sample_leaderboards") || msg.includes("42P01")) {
      return NextResponse.json(
        {
          error:
            "Table public.sample_leaderboards does not exist yet. Run the provided SQL migration in Supabase SQL Editor first.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
