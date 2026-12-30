import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAuth, requireTeacher } from "@/lib/auth-guards";

const createSchema = z.object({
  title: z.string().trim().min(2, "Enter homework title."),
  instructions: z.string().trim().optional().default(""),
  dueDate: z.string().optional().nullable(),
});

function isMissing(err: { code?: string; message?: string } | null) {
  return Boolean(err && (err.code === "42P01" || (err.message ?? "").includes("course_assignments")));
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
    const { data: rows, error: qErr } = await sb
      .from("course_assignments")
      .select("*")
      .eq("course_id", courseId)
      .order("created_at", { ascending: false });

    if (isMissing(qErr)) return jsonNoStore({ tableReady: false, assignments: [] });
    if (qErr) throw new Error(qErr.message);

    const assignmentIds = (rows ?? []).map((r) => String(r.id));
    const isStaff = session.role === "admin" || session.role === "teacher";

    const submissionsByAssignment = new Map<string, Record<string, unknown>[]>();
    if (assignmentIds.length > 0) {
      const subQuery = sb
        .from("assignment_submissions")
        .select("*")
        .in("assignment_id", assignmentIds)
        .order("submitted_at", { ascending: false });
      const { data: subRows } = await (isStaff ? subQuery : subQuery.eq("user_id", session.userId));

      const userIds = Array.from(new Set((subRows ?? []).map((s) => String(s.user_id))));
      const nameMap = new Map<string, string>();
      if (isStaff && userIds.length > 0) {
        const { data: pRows } = await sb.from("profiles").select("id, name").in("id", userIds);
        for (const p of pRows ?? []) nameMap.set(String(p.id), String(p.name ?? "Student"));
      }

      for (const s of subRows ?? []) {
        const aid = String(s.assignment_id);
        const list = submissionsByAssignment.get(aid) ?? [];
        list.push({
          id: String(s.id),
          userId: String(s.user_id),
          studentName: nameMap.get(String(s.user_id)) ?? "You",
          submissionUrl: s.submission_url ? String(s.submission_url) : null,
          note: s.note ? String(s.note) : null,
          status: String(s.status ?? "SUBMITTED"),
          teacherRemark: s.teacher_remark ? String(s.teacher_remark) : null,
          score: s.score !== null && s.score !== undefined ? Number(s.score) : null,
          submittedAt: String(s.submitted_at),
        });
        submissionsByAssignment.set(aid, list);
      }
    }

    const assignments = (rows ?? []).map((r) => {
      const id = String(r.id);
      const subs = submissionsByAssignment.get(id) ?? [];
      return {
        id,
        courseId: String(r.course_id),
        title: String(r.title ?? ""),
        instructions: r.instructions ? String(r.instructions) : null,
        dueDate: r.due_date ? String(r.due_date) : null,
        createdAt: String(r.created_at),
        mySubmission: isStaff ? null : subs[0] ?? null,
        submissions: isStaff ? subs : [],
        submissionCount: subs.length,
      };
    });

    return jsonNoStore({ tableReady: true, assignments });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load assignments." },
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
      { error: parsed.error.issues[0]?.message ?? "Invalid homework." },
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

    const dueIso =
      parsed.data.dueDate && parsed.data.dueDate.trim()
        ? new Date(parsed.data.dueDate).toISOString()
        : null;

    const { data, error: insErr } = await sb
      .from("course_assignments")
      .insert({
        course_id: courseId,
        title: parsed.data.title,
        instructions: parsed.data.instructions || null,
        due_date: dueIso && !Number.isNaN(new Date(dueIso).getTime()) ? dueIso : null,
        created_by: session.userId,
      })
      .select("*")
      .single();

    if (isMissing(insErr)) {
      return NextResponse.json({ error: "Please run the latest LMS SQL migration in Supabase." }, { status: 503 });
    }
    if (insErr || !data) throw new Error(insErr?.message ?? "Failed to create homework.");
    return jsonNoStore({ ok: true, assignment: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save homework." },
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
  const assignmentId = new URL(req.url).searchParams.get("assignmentId");
  if (!assignmentId) return NextResponse.json({ error: "Missing assignmentId." }, { status: 400 });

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
    await sb.from("course_assignments").delete().eq("id", assignmentId).eq("course_id", courseId);
    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete homework." },
      { status: 500 }
    );
  }
}
