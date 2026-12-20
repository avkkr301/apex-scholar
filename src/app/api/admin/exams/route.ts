import { NextResponse } from "next/server";
import { z } from "zod";
import { generateId, mutateDb } from "@/lib/db";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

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
  negativeMarks: z.number().min(0).max(10),
  passingPercentage: z.number().min(0).max(100),
  maxTabSwitches: z.number().int().min(1).max(10),
  shuffleQuestions: z.boolean(),
  instructions: z.array(z.string().trim().min(1).max(300)).default([]),
  status: z.enum(["UPCOMING", "LIVE", "COMPLETED", "ARCHIVED"]).default("UPCOMING"),
  featured: z.boolean().default(true),
  visibleOnLanding: z.boolean().default(true),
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

  const exam = await mutateDb((db) => {
    const now = new Date().toISOString();
    const created = {
      id: generateId("exm"),
      ...parsed.data,
      code: parsed.data.code.toUpperCase(),
      resultsPublished: false,
      createdAt: now,
      updatedAt: now,
    };
    db.exams.unshift(created);
    return created;
  });

  return jsonNoStore({ exam }, { status: 201 });
}
