import { NextResponse } from "next/server";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";
import { syncAllPublishedExamWinners } from "@/lib/wallet";

export async function POST() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const result = await syncAllPublishedExamWinners();
    return jsonNoStore({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to sync published winners." },
      { status: 500 }
    );
  }
}
