import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const BUCKET = "question-images";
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

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Please select an image file." }, { status: 400 });
    }
    if (file.size > 4 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Banner image must be under 4 MB." },
        { status: 413 }
      );
    }

    const rawExt = file.name.split(".").pop()?.toLowerCase() ?? "";
    const fromExt = EXT_TO_MIME[rawExt];
    const ext = ALLOWED_TYPES[file.type] ?? fromExt?.ext;
    const contentType = ALLOWED_TYPES[file.type]
      ? file.type
      : fromExt?.mime ?? "image/jpeg";
    if (!ext) {
      return NextResponse.json(
        { error: "Upload a PNG, JPG, WEBP, or GIF image." },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    // Ensure public bucket exists (safe if already exists)
    await sb.storage
      .createBucket(BUCKET, { public: true })
      .catch(() => null);

    const filePath = `course-banners/${Date.now()}-${crypto
      .randomBytes(4)
      .toString("hex")}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const { error: upErr } = await sb.storage
      .from(BUCKET)
      .upload(filePath, bytes, { contentType, upsert: false });
    if (upErr) throw new Error(upErr.message);

    const { data } = sb.storage.from(BUCKET).getPublicUrl(filePath);
    return jsonNoStore({ ok: true, url: data.publicUrl });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Banner upload failed." },
      { status: 500 }
    );
  }
}
