import { NextResponse } from "next/server";
import { z } from "zod";
import { getContactMessageByTicket } from "@/lib/repo";

const trackSchema = z.object({
  ticketId: z.string().trim().min(4, "Enter a valid Reference ID.").max(40),
  replyContact: z.string().trim().min(4, "Enter the mobile/contact used.").max(120),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = trackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid ticket lookup." },
      { status: 400 }
    );
  }

  try {
    const msg = await getContactMessageByTicket(parsed.data.ticketId, parsed.data.replyContact);
    if (!msg) {
      return NextResponse.json(
        { error: "No matching ticket found. Double-check your Reference ID and mobile number." },
        { status: 404 }
      );
    }

    // Never expose internal adminNote to the public!
    return NextResponse.json({
      ticket: {
        ticketId: msg.ticketId,
        name: msg.name,
        regNo: msg.regNo ?? null,
        category: msg.category,
        subject: msg.subject,
        message: msg.message,
        status: msg.status,
        adminReply: msg.adminReply ?? null,
        repliedAt: msg.repliedAt ?? null,
        createdAt: msg.createdAt,
        updatedAt: msg.updatedAt,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to check ticket status right now." },
      { status: 500 }
    );
  }
}
