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
}): Promise<void> {
  const code = (params.rawCode ?? "").trim().toUpperCase();
  if (!code || code.length < 4) return;

  try {
    const sb = getSupabaseAdmin();
    const { data: referrer } = await sb
      .from("profiles")
      .select("id, referral_code")
      .eq("referral_code", code)
      .maybeSingle();

    if (!referrer || String(referrer.id) === params.refereeId) return;

    await sb
      .from("profiles")
      .update({ referred_by: referrer.id })
      .eq("id", params.refereeId);

    await sb.from("referrals").insert({
      referrer_id: referrer.id,
      referee_id: params.refereeId,
      referral_code: code,
      status: "PENDING",
      bonus_amount: DEFAULT_REFERRAL_BONUS_INR,
    });
  } catch {
    // Non-fatal if referrals table migration hasn't been executed yet
  }
}

/** Idempotently credits the referrer's wallet once a referred friend completes their first approved enrollment. */
export async function creditReferralBonusIfEligible(params: {
  refereeId: string;
  reason: string;
}): Promise<boolean> {
  try {
    const sb = getSupabaseAdmin();
    const { data: refRow } = await sb
      .from("referrals")
      .select("*")
      .eq("referee_id", params.refereeId)
      .eq("status", "PENDING")
      .maybeSingle();

    if (!refRow) return false;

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
      // Revert status if wallet insert failed (e.g. migration pending)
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
