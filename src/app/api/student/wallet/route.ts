import { NextResponse } from "next/server";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { getUserWalletSummary } from "@/lib/wallet";

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const summary = await getUserWalletSummary(session.userId);
    return jsonNoStore(summary);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load wallet." },
      { status: 500 }
    );
  }
}
