import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { uploadScreenshot } from "@/lib/repo";
import {
  cleanupEnrollmentScreenshot,
  mapCourseEnrollment,
} from "@/lib/course-enrollments";
import { jsonNoStore, requireAuth } from "@/lib/auth-guards";

const ALLOWED_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const EXT_TO_MIME: Record<string, { ext: string; mime: string }> = {
  png: { ext: "png", mime: "image/png" },
  jpg: { ext: "jpg", mime: "image/jpeg" },
  jpeg: { ext: "jpg", mime: "image/jpeg" },
  webp: { ext: "webp", mime: "image/webp" },
  gif: { ext: "gif", mime: "image/gif" },
};

export async function POST(
  req: Request,
  context: { params: Promise<{ enrollmentId: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { enrollmentId } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data: existing } = await sb
      .from("course_enrollments")
      .select("*")
      .eq("id", enrollmentId)
      .maybeSingle();

    if (!existing || existing.user_id !== session.userId) {
      return NextResponse.json({ error: "Enrollment not found." }, { status: 404 });
    }
    if (existing.status === "APPROVED") {
      return NextResponse.json(
        { error: "You are already approved and enrolled in this course." },
        { status: 409 }
      );
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Could not read screenshot. Please try a smaller PNG/JPG image." },
        { status: 400 }
      );
    }

    if (formData.get("paymentConfirmed") !== "true") {
      return NextResponse.json(
        { error: "Please confirm that you have completed the UPI payment." },
        { status: 400 }
      );
    }

    const file = formData.get("screenshot");
    const hasFile = file instanceof File && file.size > 0;
    let ext: string | undefined;
    let contentType = "image/jpeg";

    if (hasFile) {
      if (file.size > 4 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Screenshot must be under 4 MB." },
          { status: 413 }
        );
      }

      const rawExt = file.name.split(".").pop()?.toLowerCase() ?? "";
      const fromExt = EXT_TO_MIME[rawExt];
      ext = ALLOWED_TYPES[file.type] ?? fromExt?.ext;
      contentType = ALLOWED_TYPES[file.type]
        ? file.type
        : fromExt?.mime ?? "image/jpeg";
      if (!ext) {
        return NextResponse.json(
          { error: "Upload a PNG, JPG, WEBP, or GIF image." },
          { status: 400 }
        );
      }
    }

    const utrNumber = String(formData.get("utrNumber") ?? "").trim().slice(0, 80);
    const patch: Record<string, unknown> = {
      status: "PENDING_APPROVAL",
      payment_confirmed: true,
      utr_number: utrNumber || null,
      rejection_reason: null,
      updated_at: new Date().toISOString(),
    };

    if (hasFile && ext) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const storagePath = await uploadScreenshot(
        session.userId,
        String(existing.enrollment_no),
        bytes,
        contentType,
        ext
      );

      // Auto-delete previous screenshot if student is re-uploading
      if (existing.screenshot_path) {
        await cleanupEnrollmentScreenshot(String(existing.screenshot_path));
      }
      patch.screenshot_path = storagePath;
      patch.screenshot_original_name = file.name.slice(0, 120);
      patch.screenshot_uploaded_at = new Date().toISOString();
    }

    const { data: updated, error: updErr } = await sb
      .from("course_enrollments")
      .update(patch)
      .eq("id", enrollmentId)
      .select("*")
      .single();

    if (updErr || !updated) throw new Error(updErr?.message ?? "Failed to save payment proof.");

    return jsonNoStore({
      ok: true,
      enrollment: mapCourseEnrollment(updated as Record<string, unknown>),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload payment proof." },
      { status: 500 }
    );
  }
}
