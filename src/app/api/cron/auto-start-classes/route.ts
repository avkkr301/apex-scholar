import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { syncDailyCourseClasses } from "@/lib/live-classes";
import { jsonNoStore } from "@/lib/auth-guards";

/**
 * Optional Cron endpoint (e.g., Vercel Cron every 5 mins) to auto-start scheduled
 * daily course classes even if no user visits the dashboard at that exact minute.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const sb = getSupabaseAdmin();
    const result = await syncDailyCourseClasses(sb);
    return jsonNoStore({ ok: true, ...result, ranAt: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Auto-start sync failed." },
      { status: 500 }
    );
  }
}
