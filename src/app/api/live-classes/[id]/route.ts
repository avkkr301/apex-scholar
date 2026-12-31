import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isMissingLiveClassesTable, mapLiveClass } from "@/lib/live-classes";
import { getSessionJoinWindow } from "@/lib/live-class-format";
import { jsonNoStore, requireAuth, requireTeacher } from "@/lib/auth-guards";

const patchClassSchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  subject: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().optional(),
  courseId: z.string().uuid().optional().nullable(),
  teacherId: z.string().uuid().optional(),
  scheduledAt: z.string().optional(),
  durationMinutes: z.coerce.number().int().min(10).max(360).optional(),
  status: z.enum(["SCHEDULED", "LIVE", "ENDED"]).optional(),
  isLocked: z.boolean().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data, error: fetchErr } = await sb
      .from("live_classes")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (isMissingLiveClassesTable(fetchErr)) {
      return NextResponse.json(
        { error: "Live classes table not initialized yet." },
        { status: 503 }
      );
    }
    if (fetchErr) throw new Error(fetchErr.message);
    if (!data) {
      return NextResponse.json({ error: "Live class not found." }, { status: 404 });
    }

    const row = data as Record<string, unknown>;
    const teacherId = String(row.teacher_id);
    const courseId = row.course_id ? String(row.course_id) : null;

    // Fetch teacher profile, viewer profile, course & enrollment ALL IN PARALLEL (cuts 3 DB round-trips!)
    const [
      { data: teacherRow },
      { data: meRow },
      cRes,
      enrRes,
    ] = await Promise.all([
      sb
        .from("profiles")
        .select("id, name, subject_specialty, qualification")
        .eq("id", teacherId)
        .maybeSingle(),
      sb
        .from("profiles")
        .select("id, name, college, role")
        .eq("id", session.userId)
        .maybeSingle(),
      courseId
        ? sb
            .from("courses")
            .select("id, title, code, announcement, fee")
            .eq("id", courseId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      courseId && session.role === "student"
        ? sb
            .from("course_enrollments")
            .select("status")
            .eq("course_id", courseId)
            .eq("user_id", session.userId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    const teacherMap = new Map<
      string,
      { name: string; subjectSpecialty?: string; qualification?: string }
    >();
    if (teacherRow) {
      teacherMap.set(teacherId, {
        name: String(teacherRow.name ?? "Faculty"),
        subjectSpecialty: teacherRow.subject_specialty
          ? String(teacherRow.subject_specialty)
          : undefined,
        qualification: teacherRow.qualification
          ? String(teacherRow.qualification)
          : undefined,
      });
    }

    const courseMap = new Map<
      string,
      { title: string; code: string; announcement?: string | null }
    >();
    const cRow = cRes.data;
    if (courseId && cRow) {
      courseMap.set(courseId, {
        title: String(cRow.title ?? "Course"),
        code: String(cRow.code ?? ""),
        announcement: cRow.announcement ? String(cRow.announcement) : null,
      });

      // Access control: PAID courses require an APPROVED enrollment for students!
      const courseFee = Number(cRow.fee ?? 0);
      if (session.role === "student" && courseFee > 0) {
        const enr = enrRes.data;
        const enrErr = enrRes.error;
        if (!enrErr && enr?.status !== "APPROVED") {
          return NextResponse.json(
            {
              error:
                enr?.status === "PENDING_APPROVAL"
                  ? "Your course payment is awaiting admin approval. Once approved, you can join live classes!"
                  : "Please enroll and complete the course fee in Live Classes tab to join this session.",
            },
            { status: 403 }
          );
        }
      }
    }

    const canHost = session.role === "admin" || session.userId === teacherId;

    // Resource protection: both students & non-admin teachers may only enter a SCHEDULED room
    // within 30 minutes of its scheduled start time (LIVE rooms stay open anytime).
    const roomStatus = String(row.status ?? "SCHEDULED");
    if (session.role !== "admin" && roomStatus === "SCHEDULED") {
      const win = getSessionJoinWindow(
        String(row.scheduled_at ?? ""),
        roomStatus,
        Date.now(),
        Number(row.duration_minutes ?? 60)
      );
      if (!win.canLaunch) {
        return NextResponse.json(
          { error: win.reason, opensAtMs: win.opensAtMs, opensAtLabel: win.opensAtLabel },
          { status: 403 }
        );
      }
    }

    return jsonNoStore({
      liveClass: mapLiveClass(row, teacherMap, courseMap),
      viewer: {
        userId: session.userId,
        name: String(meRow?.name ?? session.name ?? "Participant"),
        college: meRow?.college ? String(meRow.college) : "",
        role: session.role,
        canHost,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load class." },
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

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = patchClassSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
      { status: 400 }
    );
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: existing } = await sb
      .from("live_classes")
      .select("id, teacher_id, status, scheduled_at, duration_minutes, course_id")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Live class not found." }, { status: 404 });
    }
    if (session.role !== "admin" && existing.teacher_id !== session.userId) {
      return NextResponse.json(
        { error: "Only the assigned teacher or admin can manage this class." },
        { status: 403 }
      );
    }

    const d = parsed.data;
    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (d.title !== undefined) patch.title = d.title;
    if (d.isLocked !== undefined) patch.is_locked = d.isLocked;
    if (d.subject !== undefined) patch.subject = d.subject;
    if (d.description !== undefined) patch.description = d.description || null;
    if (d.durationMinutes !== undefined) patch.duration_minutes = d.durationMinutes;
    if (session.role === "admin" && d.teacherId !== undefined) {
      patch.teacher_id = d.teacherId;
    }
    if (session.role === "admin" && d.courseId !== undefined) {
      patch.course_id = d.courseId || null;
    }
    if (d.scheduledAt !== undefined) {
      const dt = new Date(d.scheduledAt);
      if (!Number.isNaN(dt.getTime())) patch.scheduled_at = dt.toISOString();
    }
    if (d.status !== undefined) {
      if (
        d.status === "LIVE" &&
        existing.status !== "LIVE" &&
        session.role !== "admin"
      ) {
        const win = getSessionJoinWindow(
          String(existing.scheduled_at ?? ""),
          String(existing.status ?? "SCHEDULED"),
          Date.now(),
          Number(existing.duration_minutes ?? 60)
        );
        if (!win.canLaunch) {
          return NextResponse.json({ error: win.reason }, { status: 403 });
        }
      }
      patch.status = d.status;
      if (d.status === "LIVE" && existing.status !== "LIVE") {
        patch.started_at = new Date().toISOString();
        patch.manually_ended = false;
      }
      if (d.status === "ENDED") {
        patch.ended_at = new Date().toISOString();
        patch.manually_ended = true;
      }
    }

    let { data: updated, error: updErr } = await sb
      .from("live_classes")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (updErr && updErr.message?.includes("manually_ended")) {
      delete patch.manually_ended;
      const retry = await sb
        .from("live_classes")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();
      updated = retry.data;
      updErr = retry.error;
    }

    if (updErr || !updated) throw new Error(updErr?.message ?? "Update failed.");

    return jsonNoStore({
      liveClass: mapLiveClass(updated as Record<string, unknown>),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update class." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data: existing } = await sb
      .from("live_classes")
      .select("id, teacher_id")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Live class not found." }, { status: 404 });
    }
    if (session.role !== "admin" && existing.teacher_id !== session.userId) {
      return NextResponse.json(
        { error: "Only the assigned teacher or admin can delete this class." },
        { status: 403 }
      );
    }

    const { error: delErr } = await sb.from("live_classes").delete().eq("id", id);
    if (delErr) throw new Error(delErr.message);

    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete class." },
      { status: 500 }
    );
  }
}
