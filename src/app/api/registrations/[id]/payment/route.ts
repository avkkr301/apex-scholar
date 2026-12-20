import { NextResponse } from "next/server";
import {
  getRegistrationById,
  getUserById,
  updateRegistrationPayment,
  uploadScreenshot,
} from "@/lib/repo";
import { getSession } from "@/lib/session";
import { jsonNoStore } from "@/lib/auth-guards";

const ALLOWED_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
};

const MAX_BYTES = 5 * 1024 * 1024; // 5MB

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const formData = await req.formData();
    const file = formData.get("screenshot");
    const confirmedRaw = String(formData.get("confirmed") ?? "false");
    const utrNumber = String(formData.get("utrNumber") ?? "").trim().slice(0, 60);
    const lookupRegNo = String(formData.get("regNo") ?? "").trim().toUpperCase();
    const lookupContact = String(formData.get("contact") ?? "").trim().toLowerCase();

    if (confirmedRaw !== "true") {
      return NextResponse.json(
        { error: "Please confirm that you have completed the UPI payment." },
        { status: 400 }
      );
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Please attach your payment screenshot image (PNG, JPG, or WEBP)." },
        { status: 400 }
      );
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Only PNG, JPG, or WEBP screenshot images are allowed." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Screenshot size must be under 5 MB." },
        { status: 400 }
      );
    }

    const reg = await getRegistrationById(id);
    if (!reg) {
      return NextResponse.json({ error: "Registration record not found." }, { status: 404 });
    }

    const session = await getSession();
    const owner = await getUserById(reg.userId);
    const isSessionOwner = session && (session.userId === reg.userId || session.role === "admin");
    const isLookupOwner =
      owner &&
      lookupRegNo &&
      lookupContact &&
      reg.regNo.toUpperCase() === lookupRegNo &&
      (owner.email.toLowerCase() === lookupContact || owner.mobile === lookupContact);

    if (!isSessionOwner && !isLookupOwner) {
      return NextResponse.json(
        {
          error:
            "Unauthorized. Please log in or verify using your Registration No. and email/mobile.",
        },
        { status: 403 }
      );
    }

    if (reg.status === "APPROVED") {
      return NextResponse.json(
        { error: "This registration is already approved by admin." },
        { status: 400 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const storagePath = await uploadScreenshot(
      reg.userId,
      reg.regNo,
      bytes,
      file.type,
      ext
    );

    const updated = await updateRegistrationPayment(reg.id, {
      utrNumber: utrNumber || reg.utrNumber,
      screenshotPath: storagePath,
      screenshotOriginalName: file.name.slice(0, 120),
    });

    return jsonNoStore({
      ok: true,
      registration: updated,
      message:
        "Payment screenshot submitted! Admin will review and approve your registration shortly.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed. Please try again." },
      { status: 500 }
    );
  }
}
