import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const schema = z.object({
  title: z.string().trim().min(3, "Enter a short title.").max(120),
  message: z.string().trim().min(5, "Enter announcement message.").max(500),
  href: z.string().trim().max(200).optional().default("/dashboard"),
  targetCourseId: z.string().uuid().optional().nullable(),
});

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();
    const { data, error: qErr } = await sb
      .from("student_broadcasts")
      .select("id, title, message, href, target_course_id, created_at")
      .order("created_at", { ascending: false })
      .limit(20);

    if (qErr) {
      return jsonNoStore({ tableReady: false, broadcasts: [] });
    }
    return jsonNoStore({ tableReady: true, broadcasts: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load broadcasts." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid announcement." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const safeHref = d.href.startsWith("/") ? d.href : "/dashboard";

  try {
    const sb = getSupabaseAdmin();
    const { data: created, error: insErr } = await sb
      .from("student_broadcasts")
      .insert({
        title: d.title,
        message: d.message,
        href: safeHref,
        target_course_id: d.targetCourseId || null,
        created_by: session.userId,
      })
      .select("*")
      .single();

    if (insErr) {
      if (insErr.code === "42P01" || insErr.message?.includes("student_broadcasts")) {
        return NextResponse.json(
          { error: "Please run the latest SQL migration (student_broadcasts) in Supabase first." },
          { status: 503 }
        );
      }
      throw new Error(insErr.message);
    }

    return jsonNoStore({ ok: true, broadcast: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send broadcast." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });

  try {
    const sb = getSupabaseAdmin();
    const { error: delErr } = await sb.from("student_broadcasts").delete().eq("id", id);
    if (delErr) throw new Error(delErr.message);
    return jsonNoStore({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete broadcast." },
      { status: 500 }
    );
  }
}
