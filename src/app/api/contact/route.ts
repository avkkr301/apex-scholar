import { NextResponse } from "next/server";
import { z } from "zod";
import { createContactMessage } from "@/lib/repo";
import { getSession } from "@/lib/session";

const ALLOWED_CATEGORIES = [
  "Payment / Screenshot Issue",
  "Exam & Technical Help",
  "Refund Request",
  "Result / Rank Query",
  "Account / Profile Help",
  "Privacy / Data Deletion",
  "General Inquiry",
] as const;

const contactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name.").max(100),
  replyContact: z
    .string()
    .trim()
    .min(4, "Please enter your mobile number or reply contact.")
    .max(120),
  regNo: z.string().trim().max(40).optional().default(""),
  category: z.enum(ALLOWED_CATEGORIES).default("General Inquiry"),
  subject: z.string().trim().min(3, "Please enter a brief subject.").max(140),
  message: z
    .string()
    .trim()
    .min(10, "Please describe your question in at least 10 characters.")
    .max(2500),
  // Silent anti-spam honeypot field (should always be empty)
  website: z.string().optional().default(""),
});

// Lightweight per-instance IP rate limiter (max 5 submissions per 10 minutes)
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const submissionBuckets = new Map<string, number[]>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (submissionBuckets.get(key) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= RATE_LIMIT_MAX) {
    submissionBuckets.set(key, recent);
    return true;
  }
  recent.push(now);
  submissionBuckets.set(key, recent);
  // Keep map small
  if (submissionBuckets.size > 500) {
    for (const [k, v] of submissionBuckets.entries()) {
      const alive = v.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (alive.length === 0) submissionBuckets.delete(k);
      else submissionBuckets.set(k, alive);
    }
  }
  return false;
}

export async function POST(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for");
  const clientIp = (forwarded?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "anon").trim();

  const body = await req.json().catch(() => null);
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please check your form details." },
      { status: 400 }
    );
  }

  // Silently accept bots that fill the hidden honeypot field
  if (parsed.data.website.trim().length > 0) {
    return NextResponse.json({
      ticketId: "SUP-OK",
      message: "Your message has been received.",
    });
  }

  if (isRateLimited(clientIp)) {
    return NextResponse.json(
      {
        error:
          "You have submitted several messages recently. Please wait a few minutes before sending another.",
      },
      { status: 429 }
    );
  }

  try {
    const session = await getSession().catch(() => null);
    const saved = await createContactMessage({
      userId: session?.userId,
      name: parsed.data.name,
      replyContact: parsed.data.replyContact,
      regNo: parsed.data.regNo.trim().toUpperCase() || undefined,
      category: parsed.data.category,
      subject: parsed.data.subject,
      message: parsed.data.message,
    });

    return NextResponse.json(
      {
        ticketId: saved.ticketId,
        createdAt: saved.createdAt,
        message: "Your message has been submitted! Our team will review it in the admin portal.",
      },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("contact_messages") || msg.includes("42P01")) {
      return NextResponse.json(
        {
          error:
            "Contact form storage is not initialized yet. Please ask the administrator to run the contact_messages SQL migration.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Unable to submit your message right now. Please try again shortly." },
      { status: 500 }
    );
  }
}
