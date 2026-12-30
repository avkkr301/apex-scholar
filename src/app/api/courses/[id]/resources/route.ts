import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAuth, requireTeacher } from "@/lib/auth-guards";
import type { CourseResource } from "@/lib/types";

const createSchema = z.object({
  kind: z.enum(["REPLAY", "NOTES"]),
  title: z.string().trim().min(2, "Enter a title.").max(140),
  url: z.string().trim().url("Enter a valid https:// URL.").max(1000),
  notes: z.string().trim().max(500).optional().default(""),
  isFreePreview: z.boolean().optional().default(false),
  liveClassId: z.string().uuid().optional().nullable(),
});

function isMissingResourcesTable(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = err.message ?? "";
  return err.code === "42P01" || msg.includes("course_resources");
}

function mapResource(r: Record<string, unknown>): CourseResource {
  return {
    id: String(r.id),
    courseId: String(r.course_id),
    liveClassId: r.live_class_id ? String(r.live_class_id) : null,
    kind: r.kind === "NOTES" ? "NOTES" : "REPLAY",
    title: String(r.title ?? ""),
    url: String(r.url ?? ""),
    notes: r.notes ? String(r.notes) : null,
    isFreePreview: Boolean(r.is_free_preview),
    createdBy: r.created_by ? String(r.created_by) : null,
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id: courseId } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data: course } = await sb
      .from("courses")
      .select("id, fee, teacher_id")
      .eq("id", courseId)
      .maybeSingle();

    if (!course) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }

    // Paid courses restrict replays & PDF notes to approved students, assigned teacher, or admin
    if (session.role === "student" && Number(course.fee ?? 0) > 0) {
      const { data: enr } = await sb
        .from("course_enrollments")
        .select("status")
        .eq("course_id", courseId)
        .eq("user_id", session.userId)
        .maybeSingle();
      if (enr?.status !== "APPROVED") {
        return NextResponse.json(
          { error: "Enroll in this course to unlock recorded replays and PDF notes." },
          { status: 403 }
        );
      }
    }

    const { data: rows, error: qErr } = await sb
      .from("course_resources")
      .select("*")
      .eq("course_id", courseId)
      .order("created_at", { ascending: false });

    if (isMissingResourcesTable(qErr)) {
      return jsonNoStore({ tableReady: false, resources: [] });
    }
    if (qErr) throw new Error(qErr.message);

    return jsonNoStore({
      tableReady: true,
      resources: (rows ?? []).map((r) => mapResource(r as Record<string, unknown>)),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load resources." },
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
  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid resource details." },
      { status: 400 }
    );
  }
  const d = parsed.data;
  if (!/^https?:\/\//i.test(d.url)) {
    return NextResponse.json({ error: "Only http(s) links are allowed." }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: course } = await sb
      .from("courses")
      .select("id, teacher_id")
      .eq("id", courseId)
      .maybeSingle();

    if (!course) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }
    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json(
        { error: "Only the assigned teacher or admin can add course resources." },
        { status: 403 }
      );
    }

    const { data: created, error: insErr } = await sb
      .from("course_resources")
      .insert({
        course_id: courseId,
        live_class_id: d.liveClassId || null,
        kind: d.kind,
        title: d.title,
        url: d.url,
        notes: d.notes || null,
        is_free_preview: Boolean(d.isFreePreview),
        created_by: session.userId,
      })
      .select("*")
      .single();

    if (isMissingResourcesTable(insErr)) {
      return NextResponse.json(
        { error: "Please run the latest SQL migration (course_resources) in Supabase first." },
        { status: 503 }
      );
    }
    if (insErr || !created) throw new Error(insErr?.message ?? "Failed to save resource.");

    return jsonNoStore(
      { ok: true, resource: mapResource(created as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save resource." },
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
  const { searchParams } = new URL(req.url);
  const resourceId = searchParams.get("resourceId");
  if (!resourceId) {
    return NextResponse.json({ error: "Missing resourceId." }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: course } = await sb
      .from("courses")
      .select("id, teacher_id")
      .eq("id", courseId)
      .maybeSingle();

    if (!course) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }
    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { error: delErr } = await sb
      .from("course_resources")
      .delete()
      .eq("id", resourceId)
      .eq("course_id", courseId);

    if (delErr) throw new Error(delErr.message);
    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete resource." },
      { status: 500 }
    );
  }
}
