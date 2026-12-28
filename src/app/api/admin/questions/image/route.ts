import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const BUCKET = "question-images";
const ALLOWED = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"]);
const MAX_BYTES = 3 * 1024 * 1024;

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please attach an image file." }, { status: 400 });
    }
    if (!ALLOWED.has(file.type)) {
      return NextResponse.json(
        { error: "Supported formats: PNG, JPG, WEBP, GIF." },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Diagram image must be under 3 MB." },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    // Auto-create public bucket if missing
    await sb.storage.createBucket(BUCKET, { public: true }).catch(() => {});

    const ext = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "png";
    const filename = `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const up = await sb.storage.from(BUCKET).upload(filename, bytes, {
      contentType: file.type,
      upsert: false,
    });
    if (up.error) {
      return NextResponse.json(
        { error: `Upload failed: ${up.error.message}. You can also paste an HTTPS image URL directly.` },
        { status: 500 }
      );
    }

    const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(filename);
    return jsonNoStore({ url: pub.publicUrl, filename }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Image upload failed." },
      { status: 500 }
    );
  }
}
