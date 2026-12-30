import crypto from "crypto";
import { getSupabaseAdmin } from "./supabase";

export const DEFAULT_REFERRAL_BONUS_INR = 50;

export function makeReferralCode(name: string, userId: string): string {
  const prefix = name
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, "X");
  const hash = crypto
    .createHash("sha256")
    .update(userId)
    .digest("hex")
    .slice(0, 4)
    .toUpperCase();
  return `${prefix}${hash}`;
}

/** Ensures the given profile has a persistent unique referral_code. */
export async function ensureUserReferralCode(userId: string, name: string): Promise<string> {
  const sb = getSupabaseAdmin();
  const { data: row } = await sb
    .from("profiles")
    .select("referral_code")
    .eq("id", userId)
    .maybeSingle();

  if (row?.referral_code) {
    return String(row.referral_code);
  }

  let candidate = makeReferralCode(name, userId);
  const { error } = await sb
    .from("profiles")
    .update({ referral_code: candidate })
    .eq("id", userId);

  if (error && error.code === "23505") {
    candidate = `${candidate.slice(0, 4)}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    await sb.from("profiles").update({ referral_code: candidate }).eq("id", userId);
  }
  return candidate;
}

/** Records a pending referral link right after student signup (non-fatal if migration not run). */
export async function linkReferralOnSignup(params: {
  refereeId: string;
  rawCode?: string | null;
}): Promise<boolean> {
  const code = (params.rawCode ?? "").trim().toUpperCase();
  if (!code || code.length < 4) return false;

  try {
    const sb = getSupabaseAdmin();
    // Case-insensitive match so copied/typed lowercase codes always link properly
    const { data: referrer } = await sb
      .from("profiles")
      .select("id, referral_code")
      .ilike("referral_code", code)
      .maybeSingle();

    if (!referrer || String(referrer.id) === params.refereeId) return false;

    const canonicalCode = String(referrer.referral_code ?? code).toUpperCase();

    await sb
      .from("profiles")
      .update({ referred_by: referrer.id })
      .eq("id", params.refereeId);

    const { error: insErr } = await sb.from("referrals").upsert(
      {
        referrer_id: referrer.id,
        referee_id: params.refereeId,
        referral_code: canonicalCode,
        status: "PENDING",
        bonus_amount: DEFAULT_REFERRAL_BONUS_INR,
      },
      { onConflict: "referee_id", ignoreDuplicates: true }
    );
    return !insErr;
  } catch {
    // Non-fatal if referrals table migration hasn't been executed yet
    return false;
  }
}

/**
 * Idempotently credits the referrer's wallet once a referred friend has an
 * approved exam registration OR approved course enrollment.
 * Self-heals missing `referrals` rows from `profiles.referred_by`.
 */
export async function creditReferralBonusIfEligible(params: {
  refereeId: string;
  reason: string;
}): Promise<boolean> {
  try {
    const sb = getSupabaseAdmin();
    let { data: refRow } = await sb
      .from("referrals")
      .select("*")
      .eq("referee_id", params.refereeId)
      .maybeSingle();

    // Already credited — never double-credit
    if (refRow && refRow.status === "CREDITED") return false;

    // Self-healing fallback: if profiles.referred_by is set but referrals row wasn't created yet
    if (!refRow) {
      const { data: profile } = await sb
        .from("profiles")
        .select("referred_by")
        .eq("id", params.refereeId)
        .maybeSingle();

      const referrerId = profile?.referred_by ? String(profile.referred_by) : null;
      if (!referrerId || referrerId === params.refereeId) return false;

      const { data: referrer } = await sb
        .from("profiles")
        .select("id, referral_code")
        .eq("id", referrerId)
        .maybeSingle();
      if (!referrer) return false;

      const { data: inserted } = await sb
        .from("referrals")
        .upsert(
          {
            referrer_id: referrerId,
            referee_id: params.refereeId,
            referral_code: String(referrer.referral_code ?? "REF"),
            status: "PENDING",
            bonus_amount: DEFAULT_REFERRAL_BONUS_INR,
          },
          { onConflict: "referee_id" }
        )
        .select("*")
        .maybeSingle();

      refRow = inserted ?? null;
    }

    if (!refRow || refRow.status !== "PENDING") return false;

    const bonus = Math.max(0, Number(refRow.bonus_amount ?? DEFAULT_REFERRAL_BONUS_INR));
    const { data: updated } = await sb
      .from("referrals")
      .update({
        status: "CREDITED",
        credited_at: new Date().toISOString(),
      })
      .eq("id", refRow.id)
      .eq("status", "PENDING")
      .select("*")
      .maybeSingle();

    if (!updated || bonus <= 0) return false;

    const { error: txErr } = await sb.from("wallet_transactions").insert({
      user_id: refRow.referrer_id,
      type: "CREDIT",
      source: "REFERRAL_BONUS",
      amount: bonus,
      description: `Referral bonus credited (${params.reason})`,
      reference_key: `referral-bonus-${refRow.id}`,
    });

    if (txErr && txErr.code !== "23505") {
      // Revert status so it automatically retries once wallet_transactions_source_check is updated
      await sb
        .from("referrals")
        .update({ status: "PENDING", credited_at: null })
        .eq("id", refRow.id);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Self-healing reconciler: checks if any PENDING referrals belonging to this referrer
 * already have an admin-APPROVED exam registration or course enrollment, and credits them now.
 */
export async function reconcilePendingReferralsForReferrer(referrerId: string): Promise<number> {
  let creditedCount = 0;
  try {
    const sb = getSupabaseAdmin();

    // Also pull in any profile that has referred_by = referrerId but lacks a referrals row
    const { data: referredProfiles } = await sb
      .from("profiles")
      .select("id")
      .eq("referred_by", referrerId);

    if (referredProfiles && referredProfiles.length > 0) {
      const { data: refProfile } = await sb
        .from("profiles")
        .select("referral_code")
        .eq("id", referrerId)
        .maybeSingle();
      const code = String(refProfile?.referral_code ?? "REF").toUpperCase();
      for (const rp of referredProfiles) {
        const refId = String(rp.id);
        if (refId === referrerId) continue;
        await sb.from("referrals").upsert(
          {
            referrer_id: referrerId,
            referee_id: refId,
            referral_code: code,
            status: "PENDING",
            bonus_amount: DEFAULT_REFERRAL_BONUS_INR,
          },
          { onConflict: "referee_id", ignoreDuplicates: true }
        );
      }
    }

    const { data: pendingRows } = await sb
      .from("referrals")
      .select("referee_id")
      .eq("referrer_id", referrerId)
      .eq("status", "PENDING");

    if (!pendingRows || pendingRows.length === 0) return 0;

    const refereeIds = pendingRows.map((r) => String(r.referee_id));

    const [examRes, courseRes] = await Promise.all([
      sb
        .from("registrations")
        .select("user_id, reg_no")
        .in("user_id", refereeIds)
        .eq("status", "APPROVED"),
      sb
        .from("course_enrollments")
        .select("user_id, enrollment_no")
        .in("user_id", refereeIds)
        .eq("status", "APPROVED"),
    ]);

    const reasonByUser = new Map<string, string>();
    for (const r of examRes.data ?? []) {
      const uid = String(r.user_id);
      if (!reasonByUser.has(uid)) {
        reasonByUser.set(uid, `Exam Registration ${String(r.reg_no ?? "")}`.trim());
      }
    }
    for (const c of courseRes.data ?? []) {
      const uid = String(c.user_id);
      if (!reasonByUser.has(uid)) {
        reasonByUser.set(uid, `Course Enrollment ${String(c.enrollment_no ?? "")}`.trim());
      }
    }

    for (const [refereeId, reason] of reasonByUser.entries()) {
      const ok = await creditReferralBonusIfEligible({ refereeId, reason });
      if (ok) creditedCount += 1;
    }
  } catch {
    // Non-fatal
  }
  return creditedCount;
}
