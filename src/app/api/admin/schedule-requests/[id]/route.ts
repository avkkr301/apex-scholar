import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { DAY_SHORT_LABELS, formatTime12h } from "@/lib/live-class-format";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const reviewSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  adminNote: z.string().trim().max(400).optional().default(""),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review payload." }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const { data: reqRow } = await sb
      .from("course_schedule_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!reqRow) {
      return NextResponse.json({ error: "Schedule request not found." }, { status: 404 });
    }
    if (reqRow.status !== "PENDING") {
      return NextResponse.json(
        { error: "This request has already been reviewed." },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const { status, adminNote } = parsed.data;

    await sb
      .from("course_schedule_requests")
      .update({
        status,
        admin_note: adminNote || null,
        reviewed_by: session.userId,
        reviewed_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", id);

    if (status === "APPROVED") {
      const days = Array.isArray(reqRow.requested_active_days)
        ? (reqRow.requested_active_days as number[])
        : [1, 2, 3, 4, 5, 6];
      const newTime = String(reqRow.requested_start_time ?? "19:00").slice(0, 5);
      const newDur = Number(reqRow.requested_duration_minutes ?? 60);
      const newAuto = Boolean(reqRow.requested_daily_auto_start);

      const coursePatch: Record<string, unknown> = {
        daily_auto_start_enabled: newAuto,
        daily_start_time: newTime,
        duration_minutes: newDur,
        active_days: days,
        updated_at: nowIso,
      };
      if (reqRow.requested_start_date) {
        coursePatch.start_date = reqRow.requested_start_date;
      }

      const { data: course } = await sb
        .from("courses")
        .update(coursePatch)
        .eq("id", reqRow.course_id)
        .select("id, title, code")
        .maybeSingle();

      // Also sync duration on any pending SCHEDULED live sessions for this course
      await sb
        .from("live_classes")
        .update({ duration_minutes: newDur, updated_at: nowIso })
        .eq("course_id", reqRow.course_id)
        .eq("status", "SCHEDULED");

      // Notify EVERY enrolled student via course announcement + targeted broadcast bell!
      const dayLabels = days.map((d) => DAY_SHORT_LABELS[d]).join(", ");
      const msg = newAuto
        ? `Updated class schedule: Daily at ${formatTime12h(newTime)} IST (${newDur} min) • ${dayLabels}. Classroom opens 30 minutes before start time.`
        : `Updated class schedule: ${newDur} min sessions (faculty launches 30 minutes before scheduled start).`;

      await sb
        .from("course_announcements")
        .insert({
          course_id: reqRow.course_id,
          title: "Class Timing Updated (Approved)",
          message: msg,
          pinned: true,
          created_by: session.userId,
        })
        .then(() => null, () => null);

      await sb
        .from("student_broadcasts")
        .insert({
          title: `${course?.code ? `${course.code}: ` : ""}Class Time Updated`,
          message: `${course?.title ?? "Your course"} — ${msg}`,
          href: "/dashboard?tab=live-classes",
          target_course_id: reqRow.course_id,
          created_by: session.userId,
        })
        .then(() => null, () => null);
    }

    return jsonNoStore({ ok: true, status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review schedule request." },
      { status: 500 }
    );
  }
}
