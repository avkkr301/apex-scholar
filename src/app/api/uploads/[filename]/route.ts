import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { readDb, UPLOADS_DIR } from "@/lib/db";
import { getSession } from "@/lib/session";

const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

export async function GET(
  req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const safeName = path.basename(filename);
  if (safeName !== filename || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const session = await getSession();
  const db = readDb();
  const reg = db.registrations.find((r) => r.screenshotFilename === safeName);
  const url = new URL(req.url);
  const regNoParam = (url.searchParams.get("regNo") ?? "").toUpperCase();
  const contactParam = (url.searchParams.get("contact") ?? "").toLowerCase();

  let allowed = false;
  if (session?.role === "admin") {
    allowed = true;
  } else if (session && reg && reg.userId === session.userId) {
    allowed = true;
  } else if (reg && regNoParam && contactParam && reg.regNo.toUpperCase() === regNoParam) {
    const owner = db.users.find((u) => u.id === reg.userId);
    if (owner && (owner.email.toLowerCase() === contactParam || owner.mobile === contactParam)) {
      allowed = true;
    }
  }

  if (!allowed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const filePath = path.join(UPLOADS_DIR, safeName);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Screenshot not found" }, { status: 404 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const contentType = MIME_MAP[ext] ?? "application/octet-stream";
  const data = fs.readFileSync(filePath);

  return new NextResponse(data, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
