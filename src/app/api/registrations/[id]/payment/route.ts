import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { mutateDb, UPLOADS_DIR } from "@/lib/db";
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

    const session = await getSession();
    const bytes = Buffer.from(await file.arrayBuffer());

    const result = await mutateDb((db) => {
      const reg = db.registrations.find((r) => r.id === id);
      if (!reg) {
        return { error: "Registration record not found.", status: 404 as const };
      }

      const owner = db.users.find((u) => u.id === reg.userId);
      const isSessionOwner = session && (session.userId === reg.userId || session.role === "admin");
      const isLookupOwner =
        owner &&
        lookupRegNo &&
        lookupContact &&
        reg.regNo.toUpperCase() === lookupRegNo &&
        (owner.email.toLowerCase() === lookupContact || owner.mobile === lookupContact);

      if (!isSessionOwner && !isLookupOwner) {
        return {
          error: "Unauthorized. Please log in or verify using your Registration No. and email/mobile.",
          status: 403 as const,
        };
      }

      if (reg.status === "APPROVED") {
        return {
          error: "This registration is already approved by admin.",
          status: 400 as const,
        };
      }

      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      const filename = `${reg.regNo.replace(/[^A-Z0-9-]/g, "")}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, filename), bytes);

      const now = new Date().toISOString();
      reg.paymentConfirmed = true;
      reg.utrNumber = utrNumber || reg.utrNumber;
      reg.screenshotFilename = filename;
      reg.screenshotOriginalName = file.name.slice(0, 120);
      reg.screenshotUploadedAt = now;
      reg.status = "PENDING_APPROVAL";
      reg.rejectionReason = undefined;
      reg.updatedAt = now;

      return { registration: reg };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return jsonNoStore({
      ok: true,
      registration: result.registration,
      message: "Payment screenshot submitted! Admin will review and approve your registration shortly.",
    });
  } catch {
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }
}
