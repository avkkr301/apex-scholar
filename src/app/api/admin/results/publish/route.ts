import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  getExamById,
  gradeExamAndSaveResultsInDb,
  listResults,
  updateExam,
} from "@/lib/repo";
import { sendResultPublishedEmail } from "@/lib/email";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const schema = z.object({
  examId: z.string().trim().min(1),
  published: z.boolean(),
});

export async function PATCH(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid publish request" }, { status: 400 });
  }

  try {
    const exam = await getExamById(parsed.data.examId);
    if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });

    if (parsed.data.published) {
      const existing = await listResults({ examId: exam.id });
      if (existing.length === 0) {
        await gradeExamAndSaveResultsInDb(exam.id);
      }
    }

    const updated = await updateExam(exam.id, {
      resultsPublished: parsed.data.published,
      status:
        parsed.data.published && exam.status === "LIVE" ? "COMPLETED" : exam.status,
    });

    revalidatePath("/");

    const allRes = await listResults({ examId: exam.id });

    // Best-effort result emails (silently no-ops if Resend env vars are not set)
    if (parsed.data.published && allRes.length > 0) {
      Promise.allSettled(
        allRes.map((r) =>
          sendResultPublishedEmail({
            to: r.email,
            studentName: r.studentName,
            examTitle: exam.title,
            regNo: r.regNo,
            rank: r.rank,
            totalParticipants: r.totalParticipants,
            score: r.score,
            totalMarks: r.totalMarks,
            accuracy: r.accuracy,
          })
        )
      ).catch(() => {});
    }

    return jsonNoStore({
      exam: updated,
      resultCount: allRes.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update publish status." },
      { status: 500 }
    );
  }
}
