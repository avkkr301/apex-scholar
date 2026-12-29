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

    const formData = await req.formData();
    const confirmed = formData.get("paymentConfirmed");
    if (confirmed !== "true") {
      return NextResponse.json(
        { error: "Please confirm that you have completed the UPI payment." },
        { status: 400 }
      );
    }

    const file = formData.get("screenshot");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Please attach your UPI payment screenshot." },
        { status: 400 }
      );
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Screenshot must be 5 MB or smaller." },
        { status: 400 }
      );
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Upload a PNG, JPG, WEBP, or GIF image." },
        { status: 400 }
      );
    }

    const utrNumber = String(formData.get("utrNumber") ?? "").trim().slice(0, 80);
    const bytes = Buffer.from(await file.arrayBuffer());
    const storagePath = await uploadScreenshot(
      session.userId,
      existing.requestNo,
      bytes,
      file.type,
      ext
    );

    const request = await updateTopupPaymentProof(id, {
      utrNumber: utrNumber || undefined,
      screenshotPath: storagePath,
      screenshotOriginalName: file.name.slice(0, 120),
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
