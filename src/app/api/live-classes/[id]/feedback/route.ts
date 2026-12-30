import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAuth, requireTeacher } from "@/lib/auth-guards";

const feedbackSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().optional().default(""),
});

function isMissing(err: { code?: string; message?: string } | null) {
  return Boolean(err && (err.code === "42P01" || (err.message ?? "").includes("live_class_feedback")));
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id: classId } = await context.params;
  const parsed = feedbackSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Select a rating from 1 to 5 stars." }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: cls } = await sb
      .from("live_classes")
      .select("id, course_id, teacher_id")
      .eq("id", classId)
      .maybeSingle();
    if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });

    const { error: upErr } = await sb.from("live_class_feedback").upsert(
      {
        class_id: classId,
        course_id: cls.course_id ?? null,
        teacher_id: cls.teacher_id ?? null,
        user_id: session.userId,
        rating: parsed.data.rating,
        comment: parsed.data.comment || null,
      },
      { onConflict: "class_id,user_id" }
    );
    if (isMissing(upErr)) return jsonNoStore({ ok: true, skipped: true });
    if (upErr) throw new Error(upErr.message);

    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save rating." },
      { status: 500 }
    );
  }
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireTeacher();
  if (error) return error;

  const { id: classId } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data, error: qErr } = await sb
      .from("live_class_feedback")
      .select("rating, comment, created_at")
      .eq("class_id", classId)
      .order("created_at", { ascending: false });

    if (isMissing(qErr)) return jsonNoStore({ avgRating: null, count: 0, feedback: [] });
    if (qErr) throw new Error(qErr.message);

    const rows = data ?? [];
    const avgRating =
      rows.length > 0
        ? Number((rows.reduce((s, r) => s + Number(r.rating ?? 0), 0) / rows.length).toFixed(1))
        : null;
    return jsonNoStore({ avgRating, count: rows.length, feedback: rows });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load feedback." },
      { status: 500 }
    );
  }
}
