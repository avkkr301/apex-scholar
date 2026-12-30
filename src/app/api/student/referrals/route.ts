import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  DEFAULT_REFERRAL_BONUS_INR,
  ensureUserReferralCode,
  reconcilePendingReferralsForReferrer,
} from "@/lib/referrals";
import { getConfiguredSiteUrl } from "@/lib/seo";
import { jsonNoStore, requireAuth } from "@/lib/auth-guards";

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const sb = getSupabaseAdmin();
    const referralCode = await ensureUserReferralCode(session.userId, session.name);
    const siteUrl = getConfiguredSiteUrl() || "https://apex-scholar.structurecrm.me";
    const shareUrl = `${siteUrl}/signup?ref=${encodeURIComponent(referralCode)}`;

    // Auto-credit any pending referral whose friend already has an approved exam or course
    const newlyCredited = await reconcilePendingReferralsForReferrer(session.userId);

    const { data: rows, error: qErr } = await sb
      .from("referrals")
      .select("id, referee_id, status, bonus_amount, credited_at, created_at")
      .eq("referrer_id", session.userId)
      .order("created_at", { ascending: false });

    if (qErr) {
      return jsonNoStore({
        tableReady: false,
        referralCode,
        shareUrl,
        bonusPerReferral: DEFAULT_REFERRAL_BONUS_INR,
        totalReferred: 0,
        totalCredited: 0,
        totalEarned: 0,
        referrals: [],
      });
    }

    const refereeIds = (rows ?? []).map((r) => String(r.referee_id));
    const namesMap = new Map<string, string>();
    if (refereeIds.length > 0) {
      const { data: pRows } = await sb
        .from("profiles")
        .select("id, name")
        .in("id", refereeIds);
      for (const p of pRows ?? []) {
        namesMap.set(String(p.id), String(p.name ?? "Student"));
      }
    }

    let totalCredited = 0;
    let totalEarned = 0;
    const referrals = (rows ?? []).map((r) => {
      const bonus = Number(r.bonus_amount ?? DEFAULT_REFERRAL_BONUS_INR);
      const isCredited = r.status === "CREDITED";
      if (isCredited) {
        totalCredited += 1;
        totalEarned += bonus;
      }
      return {
        id: String(r.id),
        friendName: namesMap.get(String(r.referee_id)) ?? "Student",
        status: isCredited ? "CREDITED" : "PENDING",
        bonusAmount: bonus,
        creditedAt: r.credited_at ? String(r.credited_at) : null,
        createdAt: String(r.created_at),
      };
    });

    return jsonNoStore({
      tableReady: true,
      referralCode,
      shareUrl,
      bonusPerReferral: DEFAULT_REFERRAL_BONUS_INR,
      totalReferred: referrals.length,
      totalCredited,
      totalEarned,
      newlyCredited,
      referrals,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load referrals." },
      { status: 500 }
    );
  }
}
