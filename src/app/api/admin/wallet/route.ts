import { NextResponse } from "next/server";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";
import { getAdminWalletOverview } from "@/lib/wallet";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const overview = await getAdminWalletOverview();
    return jsonNoStore(overview);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load wallet overview." },
      { status: 500 }
    );
  }
}
