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
  "image/gif": "gif",
};

const EXT_TO_MIME: Record<string, { ext: string; mime: string }> = {
  png: { ext: "png", mime: "image/png" },
  jpg: { ext: "jpg", mime: "image/jpeg" },
  jpeg: { ext: "jpg", mime: "image/jpeg" },
  webp: { ext: "webp", mime: "image/webp" },
  gif: { ext: "gif", mime: "image/gif" },
};

const MAX_BYTES = 4 * 1024 * 1024; // 4MB (safe under Vercel 4.5MB limit)

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Could not read uploaded file. Please try a smaller PNG/JPG screenshot." },
        { status: 400 }
      );
    }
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

    const hasFile = file instanceof File && file.size > 0;
    let ext: string | undefined;
    let contentType = "image/jpeg";

    if (hasFile) {
      const rawExt = file.name.split(".").pop()?.toLowerCase() ?? "";
      const resolvedFromExt = EXT_TO_MIME[rawExt];
      ext = ALLOWED_TYPES[file.type] ?? resolvedFromExt?.ext;
      contentType = ALLOWED_TYPES[file.type]
        ? file.type
        : resolvedFromExt?.mime ?? "image/jpeg";
      if (!ext) {
        return NextResponse.json(
          { error: "Only PNG, JPG, WEBP, or GIF screenshot images are allowed." },
          { status: 400 }
        );
      }

      if (file.size > MAX_BYTES) {
        return NextResponse.json(
          { error: "Screenshot size must be under 4 MB. Please crop or pick a smaller image." },
          { status: 413 }
        );
      }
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

    let storagePath: string | null = null;
    if (hasFile && ext) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      storagePath = await uploadScreenshot(
        reg.userId,
        reg.regNo,
        bytes,
        contentType,
        ext
      );
    }

    const updated = await updateRegistrationPayment(reg.id, {
      utrNumber: utrNumber || reg.utrNumber,
      screenshotPath: storagePath,
      screenshotOriginalName: hasFile ? file.name.slice(0, 120) : null,
    });

    return jsonNoStore({
      ok: true,
      registration: updated,
      message: hasFile
        ? "Payment screenshot submitted! Admin will review and approve your registration shortly."
        : "Payment confirmation submitted! Admin will verify and approve your registration shortly.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed. Please try again." },
      { status: 500 }
    );
  }
}
