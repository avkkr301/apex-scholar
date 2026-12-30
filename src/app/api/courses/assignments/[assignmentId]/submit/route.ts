import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAuth, requireTeacher } from "@/lib/auth-guards";

const submitSchema = z.object({
  submissionUrl: z.string().trim().max(2000).optional().default(""),
  note: z.string().trim().optional().default(""),
});

const reviewSchema = z.object({
  submissionId: z.string().uuid(),
  teacherRemark: z.string().trim().optional().default(""),
  score: z.coerce.number().min(0).max(1000).optional().nullable(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ assignmentId: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { assignmentId } = await context.params;
  const parsed = submitSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }

  const url = parsed.data.submissionUrl.trim();
  if (url && !/^https?:\/\//i.test(url)) {
    return NextResponse.json({ error: "Submission link must start with https://" }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { data, error: upErr } = await sb
      .from("assignment_submissions")
      .upsert(
        {
          assignment_id: assignmentId,
          user_id: session.userId,
          submission_url: url || null,
          note: parsed.data.note || null,
          status: "SUBMITTED",
          submitted_at: new Date().toISOString(),
        },
        { onConflict: "assignment_id,user_id" }
      )
      .select("*")
      .single();

    if (upErr) throw new Error(upErr.message);
    return jsonNoStore({ ok: true, submission: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit homework." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const { error } = await requireTeacher();
  if (error) return error;

  const parsed = reviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review." }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { error: uErr } = await sb
      .from("assignment_submissions")
      .update({
        status: "REVIEWED",
        teacher_remark: parsed.data.teacherRemark || null,
        score: parsed.data.score ?? null,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.submissionId);
    if (uErr) throw new Error(uErr.message);
    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review submission." },
      { status: 500 }
    );
  }
}
