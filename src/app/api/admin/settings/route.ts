import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { updateSettings } from "@/lib/repo";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";
import { buildUpiUri, generateUpiQrDataUrl } from "@/lib/upi";

const settingsSchema = z.object({
  siteName: z.string().trim().min(2).max(80),
  tagline: z.string().trim().min(2).max(160),
  announcement: z.string().trim().max(300),
  heroTitle: z.string().trim().min(4).max(160),
  heroSubtitle: z.string().trim().min(4).max(500),
  topperPrizeAmount: z.number().min(0).max(10000000),
  prizeDescription: z.string().trim().max(400),
  upiId: z
    .string()
    .trim()
    .min(3)
    .max(100)
    .regex(/^[\w.\-]+@[\w.\-]+$/, "Enter a valid UPI ID (e.g. name@okaxis)"),
  upiPayeeName: z.string().trim().min(2).max(80),
  upiNotePrefix: z.string().trim().min(2).max(20),
  upiAmountMode: z.enum(["EXAM_AUTO", "CUSTOM"]).default("EXAM_AUTO"),
  upiCustomAmount: z.number().min(0).max(100000).default(0),
  contactEmail: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email or leave blank")
    .optional()
    .default(""),
  contactPhone: z.string().trim().max(30).optional().default(""),
  defaultMaxTabSwitches: z.number().int().min(1).max(10),
  rules: z.array(z.string().trim().min(2).max(300)).min(1).max(12),
});

export async function PUT(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
      { status: 400 }
    );
  }

  try {
    const updated = await updateSettings(parsed.data);
    revalidatePath("/");
    const previewAmount =
      updated.upiAmountMode === "CUSTOM" && (updated.upiCustomAmount ?? 0) > 0
        ? updated.upiCustomAmount
        : undefined;
    const uri = buildUpiUri({
      upiId: updated.upiId,
      payeeName: updated.upiPayeeName,
      amount: previewAmount,
      note: `${updated.upiNotePrefix} PREVIEW`,
    });
    const qrDataUrl = await generateUpiQrDataUrl({
      upiId: updated.upiId,
      payeeName: updated.upiPayeeName,
      amount: previewAmount,
      note: `${updated.upiNotePrefix} PREVIEW`,
    });

    return jsonNoStore({
      settings: updated,
      upiPreview: { uri, qrDataUrl },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings." },
      { status: 500 }
    );
  }
}
