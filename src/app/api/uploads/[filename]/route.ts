import { NextResponse } from "next/server";
import { downloadScreenshot, getUserById, listRegistrations } from "@/lib/repo";
import { listAllWalletTopups } from "@/lib/wallet";
import { getSession } from "@/lib/session";

export async function GET(
  req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const storagePath = decodeURIComponent(filename);
  if (!storagePath || storagePath.includes("..") || storagePath.startsWith("/")) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const session = await getSession();
  const [regs, topups] = await Promise.all([
    listRegistrations(),
    listAllWalletTopups().catch(() => []),
  ]);
  const reg = regs.find((r) => {
    const raw = r.screenshotFilename ? decodeURIComponent(r.screenshotFilename) : "";
    return raw === storagePath;
  });
  const topup = !reg
    ? topups.find((t) => {
        const raw = t.screenshotFilename ? decodeURIComponent(t.screenshotFilename) : "";
        return raw === storagePath;
      })
    : undefined;

  const url = new URL(req.url);
  const regNoParam = (url.searchParams.get("regNo") ?? "").toUpperCase();
  const contactParam = (url.searchParams.get("contact") ?? "").toLowerCase();

  let allowed = false;
  if (session?.role === "admin") {
    allowed = true;
  } else if (session && reg && reg.userId === session.userId) {
    allowed = true;
  } else if (session && topup && topup.userId === session.userId) {
    allowed = true;
  } else if (reg && regNoParam && contactParam && reg.regNo.toUpperCase() === regNoParam) {
    const owner = await getUserById(reg.userId);
    if (owner && (owner.email.toLowerCase() === contactParam || owner.mobile === contactParam)) {
      allowed = true;
    }
  }

  if (!allowed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const file = await downloadScreenshot(storagePath);
  if (!file) {
    return NextResponse.json({ error: "Screenshot not found" }, { status: 404 });
  }

  return new NextResponse(file.data, {
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
