import { NextResponse } from "next/server";
import { getSupabaseAdmin, SCREENSHOT_BUCKET } from "@/lib/supabase";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

/**
 * One-click storage cleanup: removes payment screenshot blobs for all
 * already-APPROVED or REJECTED exam registrations and wallet top-up requests
 * while preserving UTRs, names, timestamps, and audit records.
 */
export async function POST() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();
    const pathsToDelete: string[] = [];

    const [regRes, topRes] = await Promise.all([
      sb
        .from("registrations")
        .select("id, screenshot_path")
        .in("status", ["APPROVED", "REJECTED"])
        .not("screenshot_path", "is", null),
      sb
        .from("wallet_topup_requests")
        .select("id, screenshot_path")
        .in("status", ["APPROVED", "REJECTED"])
        .not("screenshot_path", "is", null),
    ]);

    const regIds: string[] = [];
    if (!regRes.error) {
      for (const r of regRes.data ?? []) {
        if (r.screenshot_path) {
          pathsToDelete.push(String(r.screenshot_path));
          regIds.push(String(r.id));
        }
      }
    }

    const topIds: string[] = [];
    if (!topRes.error) {
      for (const t of topRes.data ?? []) {
        if (t.screenshot_path) {
          pathsToDelete.push(String(t.screenshot_path));
          topIds.push(String(t.id));
        }
      }
    }

    let deletedFilesCount = 0;
    const uniquePaths = Array.from(new Set(pathsToDelete));
    for (let i = 0; i < uniquePaths.length; i += 100) {
      const chunk = uniquePaths.slice(i, i + 100);
      const rem = await sb.storage.from(SCREENSHOT_BUCKET).remove(chunk);
      if (!rem.error) {
        deletedFilesCount += chunk.length;
      }
    }

    if (regIds.length > 0) {
      await sb.from("registrations").update({ screenshot_path: null }).in("id", regIds);
    }
    if (topIds.length > 0) {
      await sb
        .from("wallet_topup_requests")
        .update({ screenshot_path: null })
        .in("id", topIds);
    }

    return jsonNoStore({
      ok: true,
      deletedFilesCount,
      clearedRegistrations: regIds.length,
      clearedTopups: topIds.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cleanup failed." },
      { status: 500 }
    );
  }
}
