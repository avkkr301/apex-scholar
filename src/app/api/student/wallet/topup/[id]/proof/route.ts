import { NextResponse } from "next/server";
import { uploadScreenshot } from "@/lib/repo";
import {
  getTopupRequestById,
  getUserWalletSummary,
  updateTopupPaymentProof,
} from "@/lib/wallet";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";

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
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  try {
    const existing = await getTopupRequestById(id);
    if (!existing || existing.userId !== session.userId) {
      return NextResponse.json({ error: "Top-up request not found." }, { status: 404 });
    }
    if (existing.status === "APPROVED") {
      return NextResponse.json(
        { error: "This top-up request has already been approved and credited." },
        { status: 409 }
      );
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Could not read uploaded file. Please try a smaller PNG/JPG screenshot." },
        { status: 400 }
      );
    }
    const confirmed = formData.get("paymentConfirmed");
    if (confirmed !== "true") {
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
          { error: "Screenshot must be under 4 MB. Please crop or pick a smaller image." },
          { status: 413 }
        );
      }

      const rawExt = file.name.split(".").pop()?.toLowerCase() ?? "";
      const resolvedFromExt = EXT_TO_MIME[rawExt];
      ext = ALLOWED_TYPES[file.type] ?? resolvedFromExt?.ext;
      contentType = ALLOWED_TYPES[file.type]
        ? file.type
        : resolvedFromExt?.mime ?? "image/jpeg";
      if (!ext) {
        return NextResponse.json(
          { error: "Upload a PNG, JPG, WEBP, or GIF image." },
          { status: 400 }
        );
      }
    }

    const utrNumber = String(formData.get("utrNumber") ?? "").trim().slice(0, 80);
    let storagePath: string | null = null;
    if (hasFile && ext) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      storagePath = await uploadScreenshot(
        session.userId,
        existing.requestNo,
        bytes,
        contentType,
        ext
      );
    }

    const request = await updateTopupPaymentProof(id, {
      utrNumber: utrNumber || undefined,
      screenshotPath: storagePath,
      screenshotOriginalName: hasFile ? file.name.slice(0, 120) : null,
    });
    const summary = await getUserWalletSummary(session.userId);

    return jsonNoStore({ ok: true, request, summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload payment proof." },
      { status: 500 }
    );
  }
}
