import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAuth, requireTeacher } from "@/lib/auth-guards";

const postSchema = z.object({
  question: z.string().trim().min(3, "Write your question or doubt."),
});

const patchSchema = z.object({
  doubtId: z.string().uuid(),
  answer: z.string().trim().optional(),
  pinned: z.boolean().optional(),
});

function isMissing(err: { code?: string; message?: string } | null) {
  return Boolean(err && (err.code === "42P01" || (err.message ?? "").includes("course_doubts")));
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id: courseId } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data, error: qErr } = await sb
      .from("course_doubts")
      .select("*")
      .eq("course_id", courseId)
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100);

    if (isMissing(qErr)) return jsonNoStore({ tableReady: false, doubts: [] });
    if (qErr) throw new Error(qErr.message);

    return jsonNoStore({
      tableReady: true,
      doubts: (data ?? []).map((d) => ({
        id: String(d.id),
        courseId: String(d.course_id),
        userId: String(d.user_id),
        authorName: String(d.author_name ?? "Student"),
        authorRole: String(d.author_role ?? "student"),
        question: String(d.question ?? ""),
        answer: d.answer ? String(d.answer) : null,
        answeredName: d.answered_name ? String(d.answered_name) : null,
        answeredAt: d.answered_at ? String(d.answered_at) : null,
        pinned: Boolean(d.pinned),
        createdAt: String(d.created_at),
      })),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load doubts." },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id: courseId } = await context.params;
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid question." },
      { status: 400 }
    );
  }

  try {
    const sb = getSupabaseAdmin();
    const { data, error: insErr } = await sb
      .from("course_doubts")
      .insert({
        course_id: courseId,
        user_id: session.userId,
        author_name: session.name,
        author_role: session.role,
        question: parsed.data.question,
      })
      .select("*")
      .single();

    if (isMissing(insErr)) {
      return NextResponse.json({ error: "Please run the latest LMS SQL migration in Supabase." }, { status: 503 });
    }
    if (insErr || !data) throw new Error(insErr?.message ?? "Failed to post doubt.");
    return jsonNoStore({ ok: true, doubt: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to post doubt." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id: courseId } = await context.params;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reply." }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const patch: Record<string, unknown> = {};
    if (parsed.data.answer !== undefined) {
      patch.answer = parsed.data.answer || null;
      patch.answered_by = session.userId;
      patch.answered_name = session.name;
      patch.answered_at = new Date().toISOString();
    }
    if (parsed.data.pinned !== undefined) {
      patch.pinned = parsed.data.pinned;
    }

    const { error: uErr } = await sb
      .from("course_doubts")
      .update(patch)
      .eq("id", parsed.data.doubtId)
      .eq("course_id", courseId);
    if (uErr) throw new Error(uErr.message);

    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update doubt." },
      { status: 500 }
    );
  }
}
