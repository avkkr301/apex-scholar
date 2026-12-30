import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireTeacher } from "@/lib/auth-guards";

const schema = z.object({
  courseId: z.string().uuid(),
  title: z.string().trim().min(3),
  message: z.string().trim().min(5),
});

export async function POST(req: Request) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid nudge details." },
      { status: 400 }
    );
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: course } = await sb
      .from("courses")
      .select("id, teacher_id")
      .eq("id", parsed.data.courseId)
      .maybeSingle();
    if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { error: insErr } = await sb.from("student_broadcasts").insert({
      title: parsed.data.title,
      message: parsed.data.message,
      href: "/dashboard?tab=live-classes",
      target_course_id: parsed.data.courseId,
      created_by: session.userId,
    });
    if (insErr) {
      if (insErr.code === "42P01" || insErr.message?.includes("student_broadcasts")) {
        return NextResponse.json(
          { error: "Please run the student_broadcasts SQL migration first." },
          { status: 503 }
        );
      }
      throw new Error(insErr.message);
    }

    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send nudge." },
      { status: 500 }
    );
  }
}
