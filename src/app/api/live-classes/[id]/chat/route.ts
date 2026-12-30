import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAuth } from "@/lib/auth-guards";

const postSchema = z.object({
  text: z.string().trim().min(1).max(1000),
});

function isMissing(err: { code?: string; message?: string } | null) {
  return Boolean(err && (err.code === "42P01" || (err.message ?? "").includes("live_class_chat")));
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id: classId } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data, error: qErr } = await sb
      .from("live_class_chat")
      .select("id, sender_name, is_host, message, created_at")
      .eq("class_id", classId)
      .order("created_at", { ascending: true })
      .limit(150);

    if (isMissing(qErr)) return jsonNoStore({ messages: [] });
    if (qErr) throw new Error(qErr.message);

    return jsonNoStore({
      messages: (data ?? []).map((m) => ({
        id: String(m.id),
        senderName: String(m.sender_name ?? "Participant"),
        isHost: Boolean(m.is_host),
        text: String(m.message ?? ""),
        ts: new Date(String(m.created_at)).toLocaleTimeString("en-IN", {
          hour: "numeric",
          minute: "2-digit",
          timeZone: "Asia/Kolkata",
        }),
      })),
    });
  } catch {
    return jsonNoStore({ messages: [] });
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id: classId } = await context.params;
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Message required." }, { status: 400 });
  }

  try {
    const sb = getSupabaseAdmin();
    const isHost = session.role === "admin" || session.role === "teacher";
    const { error: insErr } = await sb.from("live_class_chat").insert({
      class_id: classId,
      user_id: session.userId,
      sender_name: session.name,
      is_host: isHost,
      message: parsed.data.text,
    });
    if (isMissing(insErr)) return jsonNoStore({ ok: true, skipped: true });
    if (insErr) throw new Error(insErr.message);
    return jsonNoStore({ ok: true });
  } catch {
    return jsonNoStore({ ok: false });
  }
}
