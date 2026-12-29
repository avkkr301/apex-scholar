import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isMissingLiveClassesTable } from "@/lib/live-classes";
import { jsonNoStore, requireAuth, requireTeacher } from "@/lib/auth-guards";
import type { LiveClassAttendanceRow } from "@/lib/types";

const actionSchema = z.object({
  action: z.enum(["join", "heartbeat", "leave"]).default("heartbeat"),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireTeacher();
  if (error) return error;

  const { id } = await context.params;
  try {
    const sb = getSupabaseAdmin();
    const { data: cls } = await sb
      .from("live_classes")
      .select("id, teacher_id")
      .eq("id", id)
      .maybeSingle();

    if (!cls) {
      return NextResponse.json({ error: "Class not found." }, { status: 404 });
    }
    if (session.role !== "admin" && cls.teacher_id !== session.userId) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { data: rows, error: aErr } = await sb
      .from("live_class_attendance")
      .select("*")
      .eq("class_id", id)
      .order("joined_at", { ascending: false });

    if (isMissingLiveClassesTable(aErr)) {
      return jsonNoStore({ attendance: [] });
    }
    if (aErr) throw new Error(aErr.message);

    const userIds = Array.from(new Set((rows ?? []).map((r) => String(r.user_id))));
    const profileMap = new Map<
      string,
      { name: string; email: string; college: string }
    >();
    if (userIds.length > 0) {
      const { data: pRows } = await sb
        .from("profiles")
        .select("id, name, email, college")
        .in("id", userIds);
      for (const p of pRows ?? []) {
        profileMap.set(String(p.id), {
          name: String(p.name ?? "Student"),
          email: String(p.email ?? ""),
          college: String(p.college ?? ""),
        });
      }
    }

    const attendance: LiveClassAttendanceRow[] = (rows ?? []).map((r) => {
      const uid = String(r.user_id);
      const p = profileMap.get(uid);
      return {
        id: String(r.id),
        classId: String(r.class_id),
        userId: uid,
        studentName: p?.name ?? "Student",
        studentEmail: p?.email,
        studentCollege: p?.college,
        joinedAt: String(r.joined_at ?? new Date().toISOString()),
        lastSeenAt: String(r.last_seen_at ?? new Date().toISOString()),
        leftAt: r.left_at ? String(r.left_at) : null,
      };
    });

    return jsonNoStore({ attendance });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load attendance." },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const parsed = actionSchema.safeParse(body);
  const action = parsed.success ? parsed.data.action : "heartbeat";

  try {
    const sb = getSupabaseAdmin();
    const now = new Date().toISOString();
    if (action === "leave") {
      await sb
        .from("live_class_attendance")
        .update({ left_at: now, last_seen_at: now })
        .eq("class_id", id)
        .eq("user_id", session.userId);
    } else {
      await sb.from("live_class_attendance").upsert(
        {
          class_id: id,
          user_id: session.userId,
          last_seen_at: now,
          left_at: null,
        },
        { onConflict: "class_id,user_id" }
      );
    }
    return jsonNoStore({ ok: true });
  } catch {
    return jsonNoStore({ ok: false });
  }
}
