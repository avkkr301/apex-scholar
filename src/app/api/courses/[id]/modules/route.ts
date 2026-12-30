import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAuth, requireTeacher } from "@/lib/auth-guards";

const createSchema = z.object({
  title: z.string().trim().min(2, "Enter module title."),
  description: z.string().trim().optional().default(""),
  sortOrder: z.coerce.number().int().min(0).optional().default(0),
});

const patchSchema = z.object({
  moduleId: z.string().uuid(),
  title: z.string().trim().min(2).optional(),
  description: z.string().trim().optional().nullable(),
  status: z.enum(["UPCOMING", "IN_PROGRESS", "COMPLETED"]).optional(),
});

function isMissing(err: { code?: string; message?: string } | null) {
  return Boolean(err && (err.code === "42P01" || (err.message ?? "").includes("course_modules")));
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
      .from("course_modules")
      .select("*")
      .eq("course_id", courseId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (isMissing(qErr)) {
      return jsonNoStore({ tableReady: false, modules: [], completionPercent: 0 });
    }
    if (qErr) throw new Error(qErr.message);

    const modules = (data ?? []).map((m) => ({
      id: String(m.id),
      courseId: String(m.course_id),
      title: String(m.title ?? ""),
      description: m.description ? String(m.description) : null,
      sortOrder: Number(m.sort_order ?? 0),
      status: String(m.status ?? "UPCOMING") as "UPCOMING" | "IN_PROGRESS" | "COMPLETED",
      completedAt: m.completed_at ? String(m.completed_at) : null,
      createdAt: String(m.created_at),
    }));
    const completed = modules.filter((m) => m.status === "COMPLETED").length;
    const completionPercent = modules.length > 0 ? Math.round((completed / modules.length) * 100) : 0;

    return jsonNoStore({ tableReady: true, modules, completionPercent });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load syllabus." },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id: courseId } = await context.params;
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid module." },
      { status: 400 }
    );
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: course } = await sb
      .from("courses")
      .select("id, teacher_id")
      .eq("id", courseId)
      .maybeSingle();
    if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { data, error: insErr } = await sb
      .from("course_modules")
      .insert({
        course_id: courseId,
        title: parsed.data.title,
        description: parsed.data.description || null,
        sort_order: parsed.data.sortOrder,
        updated_by: session.userId,
      })
      .select("*")
      .single();

    if (isMissing(insErr)) {
      return NextResponse.json({ error: "Please run the latest LMS SQL migration in Supabase." }, { status: 503 });
    }
    if (insErr || !data) throw new Error(insErr?.message ?? "Failed to create module.");
    return jsonNoStore({ ok: true, module: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save module." },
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
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: course } = await sb
      .from("courses")
      .select("id, teacher_id")
      .eq("id", courseId)
      .maybeSingle();
    if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const patch: Record<string, unknown> = {
      updated_by: session.userId,
      updated_at: new Date().toISOString(),
    };
    if (parsed.data.title !== undefined) patch.title = parsed.data.title;
    if (parsed.data.description !== undefined) patch.description = parsed.data.description;
    if (parsed.data.status !== undefined) {
      patch.status = parsed.data.status;
      patch.completed_at = parsed.data.status === "COMPLETED" ? new Date().toISOString() : null;
    }

    const { error: uErr } = await sb
      .from("course_modules")
      .update(patch)
      .eq("id", parsed.data.moduleId)
      .eq("course_id", courseId);
    if (uErr) throw new Error(uErr.message);

    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update module." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id: courseId } = await context.params;
  const moduleId = new URL(req.url).searchParams.get("moduleId");
  if (!moduleId) return NextResponse.json({ error: "Missing moduleId." }, { status: 400 });

  try {
    const sb = getSupabaseAdmin();
    const { data: course } = await sb
      .from("courses")
      .select("id, teacher_id")
      .eq("id", courseId)
      .maybeSingle();
    if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { error: dErr } = await sb
      .from("course_modules")
      .delete()
      .eq("id", moduleId)
      .eq("course_id", courseId);
    if (dErr) throw new Error(dErr.message);

    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete module." },
      { status: 500 }
    );
  }
}
