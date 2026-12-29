import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  isMissingCoursesTable,
  mapCourseAnnouncement,
} from "@/lib/live-classes";
import { jsonNoStore, requireTeacher } from "@/lib/auth-guards";

const postAnnouncementSchema = z.object({
  title: z.string().trim().min(2, "Announcement title is required.").max(120),
  message: z.string().trim().min(2, "Announcement message is required.").max(2000),
  pinned: z.boolean().optional().default(true),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id: courseId } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = postAnnouncementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid announcement." },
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

    if (!course) {
      return NextResponse.json({ error: "Course not found." }, { status: 404 });
    }
    if (session.role !== "admin" && course.teacher_id !== session.userId) {
      return NextResponse.json(
        { error: "Only the assigned teacher or admin can post announcements for this course." },
        { status: 403 }
      );
    }

    const d = parsed.data;
    const { data: created, error: insErr } = await sb
      .from("course_announcements")
      .insert({
        course_id: courseId,
        author_id: session.userId,
        author_name: session.name || (session.role === "admin" ? "Admin" : "Teacher"),
        author_role: session.role,
        title: d.title,
        message: d.message,
        pinned: d.pinned,
      })
      .select("*")
      .single();

    if (isMissingCoursesTable(insErr)) {
      return NextResponse.json(
        { error: "Please run the Courses & Announcements SQL migration first." },
        { status: 503 }
      );
    }
    if (insErr || !created) {
      throw new Error(insErr?.message ?? "Failed to post announcement.");
    }

    // Also update pinned summary on course row for fast display in Live Classroom banner
    if (d.pinned) {
      await sb
        .from("courses")
        .update({
          announcement: `${d.title}: ${d.message}`,
          updated_at: new Date().toISOString(),
        })
        .eq("id", courseId);
    }

    return jsonNoStore(
      { announcement: mapCourseAnnouncement(created as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to post announcement." },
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
  const annId = searchParams.get("announcementId");
  if (!annId) {
    return NextResponse.json({ error: "Missing announcementId." }, { status: 400 });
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

    await sb
      .from("course_announcements")
      .delete()
      .eq("id", annId)
      .eq("course_id", courseId);

    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete announcement." },
      { status: 500 }
    );
  }
}
