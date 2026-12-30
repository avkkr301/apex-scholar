import { getSupabaseAdmin } from "./supabase";
import { getPrizeForRank } from "./prizes";
import { deleteScreenshot, getSettings, listExams, listResults, listUsers } from "./repo";
import { generateUpiQrDataUrl } from "./upi";
import type {
  RedemptionLimits,
  SafeUser,
  SavedPayoutUpi,
  UtrConflictEntry,
  WalletSummary,
  WalletTopupRequest,
  WalletTopupStatus,
  WalletTransaction,
  WalletTxnSource,
  WalletTxnType,
  WithdrawalRequest,
  WithdrawalStatus,
} from "./types";

type Row = Record<string, unknown>;

function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function isMissingWalletTable(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = err.message ?? "";
  return (
    err.code === "42P01" ||
    msg.includes("wallet_transactions") ||
    msg.includes("withdrawal_requests") ||
    msg.includes("wallet_topup_requests") ||
    msg.includes("Could not find the table")
  );
}

export function mapWalletTransaction(row: Row): WalletTransaction {
  const type: WalletTxnType = row.type === "DEBIT" ? "DEBIT" : "CREDIT";
  const rawSource = String(row.source ?? "ADMIN_ADJUST");
  const source: WalletTxnSource =
    rawSource === "EXAM_WIN" ||
    rawSource === "WITHDRAWAL" ||
    rawSource === "TOPUP" ||
    rawSource === "EXAM_FEE" ||
    rawSource === "COURSE_FEE" ||
    rawSource === "REFERRAL_BONUS"
      ? rawSource
      : "ADMIN_ADJUST";

  return {
    id: String(row.id),
    userId: String(row.user_id),
    type,
    source,
    amount: roundMoney(Number(row.amount ?? 0)),
    description: String(row.description ?? ""),
    examId: row.exam_id ? String(row.exam_id) : null,
    withdrawalRequestId: row.withdrawal_request_id
      ? String(row.withdrawal_request_id)
      : null,
    referenceKey: row.reference_key ? String(row.reference_key) : null,
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapWithdrawalRequest(row: Row): WithdrawalRequest {
  const rawStatus = String(row.status ?? "PENDING");
  const status: WithdrawalStatus =
    rawStatus === "APPROVED" || rawStatus === "REJECTED" ? rawStatus : "PENDING";

  return {
    id: String(row.id),
    requestNo: String(row.request_no ?? ""),
    userId: String(row.user_id),
    amount: roundMoney(Number(row.amount ?? 0)),
    upiId: String(row.upi_id ?? ""),
    accountHolderName: row.account_holder_name
      ? String(row.account_holder_name)
      : null,
    status,
    payoutUtr: row.payout_utr ? String(row.payout_utr) : null,
    adminNote: row.admin_note ? String(row.admin_note) : null,
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapWalletTopupRequest(row: Row): WalletTopupRequest {
  const rawStatus = String(row.status ?? "AWAITING_SCREENSHOT");
  const status: WalletTopupStatus =
    rawStatus === "PENDING_APPROVAL" ||
    rawStatus === "APPROVED" ||
    rawStatus === "REJECTED"
      ? rawStatus
      : "AWAITING_SCREENSHOT";
  const pathVal = row.screenshot_path ? String(row.screenshot_path) : null;

  return {
    id: String(row.id),
    requestNo: String(row.request_no ?? ""),
    userId: String(row.user_id),
    amount: roundMoney(Number(row.amount ?? 0)),
    status,
    utrNumber: row.utr_number ? String(row.utr_number) : null,
    screenshotFilename: pathVal ? encodeURIComponent(pathVal) : null,
    screenshotOriginalName: row.screenshot_original_name
      ? String(row.screenshot_original_name)
      : null,
    screenshotUploadedAt: row.screenshot_uploaded_at
      ? String(row.screenshot_uploaded_at)
      : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function computeBalances(
  transactions: WalletTransaction[],
  withdrawals: WithdrawalRequest[]
) {
  let totalWon = 0;
  let totalTopups = 0;
  let totalSpentOnExams = 0;
  let totalCredited = 0;
  let totalWithdrawn = 0;
  let totalDebited = 0;

  for (const txn of transactions) {
    if (txn.type === "CREDIT") {
      totalCredited += txn.amount;
      if (txn.source === "EXAM_WIN") totalWon += txn.amount;
      if (txn.source === "TOPUP") totalTopups += txn.amount;
    } else {
      totalDebited += txn.amount;
      if (txn.source === "WITHDRAWAL") totalWithdrawn += txn.amount;
      if (txn.source === "EXAM_FEE") totalSpentOnExams += txn.amount;
    }
  }

  let pendingWithdrawal = 0;
  for (const req of withdrawals) {
    if (req.status === "PENDING") pendingWithdrawal += req.amount;
  }

  const settledBalance = Math.max(0, roundMoney(totalCredited - totalDebited));
  const availableBalance = Math.max(0, roundMoney(settledBalance - pendingWithdrawal));

  return {
    totalWon: roundMoney(totalWon),
    totalTopups: roundMoney(totalTopups),
    totalSpentOnExams: roundMoney(totalSpentOnExams),
    totalCredited: roundMoney(totalCredited),
    totalWithdrawn: roundMoney(totalWithdrawn),
    totalDebited: roundMoney(totalDebited),
    pendingWithdrawal: roundMoney(pendingWithdrawal),
    settledBalance,
    availableBalance,
  };
}

export async function getRedemptionLimits(): Promise<RedemptionLimits> {
  const settings = await getSettings();
  const minAmount = Math.max(1, roundMoney(settings.minRedemptionAmount ?? 1));
  const maxAmount = Math.max(minAmount, roundMoney(settings.maxRedemptionAmount ?? 50000));
  const maxDailyRequests = Math.max(0, Math.floor(settings.maxDailyRedemptions ?? 3));
  const upiChangeCooldownHours = Math.max(0, Math.floor(settings.upiChangeCooldownHours ?? 24));
  return { minAmount, maxAmount, maxDailyRequests, upiChangeCooldownHours };
}

function getIstDateKey(iso: string): string {
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "";
  // Shift to IST (+05:30)
  return new Date(ms + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export async function getSavedPayoutUpi(
  userId: string,
  cooldownHours?: number
): Promise<SavedPayoutUpi> {
  const sb = getSupabaseAdmin();
  const hours =
    cooldownHours !== undefined
      ? cooldownHours
      : (await getRedemptionLimits()).upiChangeCooldownHours;
  const { data, error } = await sb
    .from("profiles")
    .select("payout_upi_id, payout_upi_holder, payout_upi_updated_at")
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) {
    return {
      upiId: null,
      accountHolderName: null,
      updatedAt: null,
      canChange: true,
      nextChangeAt: null,
    };
  }
  const upiId = data.payout_upi_id ? String(data.payout_upi_id) : null;
  const accountHolderName = data.payout_upi_holder ? String(data.payout_upi_holder) : null;
  const updatedAt = data.payout_upi_updated_at ? String(data.payout_upi_updated_at) : null;

  let canChange = true;
  let nextChangeAt: string | null = null;
  if (upiId && updatedAt && hours > 0) {
    const unlockMs = new Date(updatedAt).getTime() + hours * 60 * 60 * 1000;
    if (unlockMs > Date.now()) {
      canChange = false;
      nextChangeAt = new Date(unlockMs).toISOString();
    }
  }
  return { upiId, accountHolderName, updatedAt, canChange, nextChangeAt };
}

export async function savePayoutUpi(input: {
  userId: string;
  upiId: string;
  accountHolderName?: string;
}): Promise<SavedPayoutUpi> {
  const limits = await getRedemptionLimits();
  const current = await getSavedPayoutUpi(input.userId, limits.upiChangeCooldownHours);
  const nextUpi = input.upiId.trim();

  if (
    current.upiId &&
    current.upiId.toLowerCase() !== nextUpi.toLowerCase() &&
    !current.canChange &&
    current.nextChangeAt
  ) {
    const hrsLeft = Math.max(
      1,
      Math.ceil((new Date(current.nextChangeAt).getTime() - Date.now()) / (60 * 60 * 1000))
    );
    throw new Error(
      `For account security, you can change your saved UPI ID in ~${hrsLeft} hour(s).`
    );
  }

  const nowIso = new Date().toISOString();
  const sb = getSupabaseAdmin();
  const { error } = await sb
    .from("profiles")
    .update({
      payout_upi_id: nextUpi,
      payout_upi_holder: input.accountHolderName?.trim() || null,
      payout_upi_updated_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", input.userId);
  if (error) {
    if (error.message?.includes("payout_upi_")) {
      throw new Error(
        "Saved payout UPI columns are not migrated yet. Please run the latest Supabase SQL migration."
      );
    }
    throw new Error(error.message);
  }
  return getSavedPayoutUpi(input.userId, limits.upiChangeCooldownHours);
}

/**
 * Scans UTR numbers across BOTH exam registrations AND wallet top-up proofs.
 * Ignores system-generated WALLET-... and FREE-... tags.
 * Returns only UTRs that appear 2 or more times across either or both tables.
 */
export async function getCrossTableUtrConflicts(): Promise<Record<string, UtrConflictEntry[]>> {
  const sb = getSupabaseAdmin();
  const [regRes, topRes, users] = await Promise.all([
    sb
      .from("registrations")
      .select("id, reg_no, user_id, fee_amount, wallet_amount_used, utr_number, status, created_at"),
    sb
      .from("wallet_topup_requests")
      .select("id, request_no, user_id, amount, utr_number, status, created_at"),
    listUsers(),
  ]);

  const userNameMap = new Map(users.map((u) => [u.id, u.name]));
  const bucket = new Map<string, UtrConflictEntry[]>();

  const pushUtr = (rawUtr: unknown, entry: UtrConflictEntry) => {
    const key = String(rawUtr ?? "").trim().toUpperCase();
    if (!key || key.length < 4 || key.startsWith("WALLET-") || key.startsWith("FREE-")) return;
    const list = bucket.get(key) ?? [];
    list.push(entry);
    bucket.set(key, list);
  };

  if (!regRes.error) {
    for (const r of regRes.data ?? []) {
      pushUtr(r.utr_number, {
        kind: "EXAM",
        id: String(r.id),
        refNo: String(r.reg_no ?? ""),
        studentName: userNameMap.get(String(r.user_id)) ?? "Student",
        amount: roundMoney(Number(r.fee_amount ?? 0)),
        status: String(r.status ?? ""),
        createdAt: String(r.created_at ?? ""),
      });
    }
  }
  if (!topRes.error && !isMissingWalletTable(topRes.error)) {
    for (const t of topRes.data ?? []) {
      pushUtr(t.utr_number, {
        kind: "TOPUP",
        id: String(t.id),
        refNo: String(t.request_no ?? ""),
        studentName: userNameMap.get(String(t.user_id)) ?? "Student",
        amount: roundMoney(Number(t.amount ?? 0)),
        status: String(t.status ?? ""),
        createdAt: String(t.created_at ?? ""),
      });
    }
  }

  const conflicts: Record<string, UtrConflictEntry[]> = {};
  for (const [utrKey, entries] of bucket.entries()) {
    if (entries.length > 1) {
      conflicts[utrKey] = entries;
    }
  }
  return conflicts;
}

export async function getUserWalletSummary(userId: string): Promise<WalletSummary> {
  const sb = getSupabaseAdmin();
  const [txRes, wdRes, topRes, limits] = await Promise.all([
    sb
      .from("wallet_transactions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    sb
      .from("withdrawal_requests")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    sb
      .from("wallet_topup_requests")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    getRedemptionLimits(),
  ]);
  const savedPayoutUpi = await getSavedPayoutUpi(userId, limits.upiChangeCooldownHours);

  if (isMissingWalletTable(txRes.error) || isMissingWalletTable(wdRes.error)) {
    return {
      tableReady: false,
      topupsReady: false,
      totalWon: 0,
      totalTopups: 0,
      totalSpentOnExams: 0,
      totalCredited: 0,
      totalWithdrawn: 0,
      totalDebited: 0,
      pendingWithdrawal: 0,
      settledBalance: 0,
      availableBalance: 0,
      todayWithdrawalCount: 0,
      limits,
      savedPayoutUpi,
      transactions: [],
      withdrawals: [],
      topups: [],
    };
  }
  if (txRes.error) throw new Error(txRes.error.message);
  if (wdRes.error) throw new Error(wdRes.error.message);

  const topupsReady = !isMissingWalletTable(topRes.error);
  const rawTopups =
    topupsReady && !topRes.error ? (topRes.data ?? []).map(mapWalletTopupRequest) : [];

  const needQr = rawTopups.some(
    (t) => t.status === "AWAITING_SCREENSHOT" || t.status === "REJECTED"
  );
  let topups = rawTopups;
  if (needQr) {
    const settings = await getSettings();
    topups = await Promise.all(
      rawTopups.map(async (t) => {
        if (t.status !== "AWAITING_SCREENSHOT" && t.status !== "REJECTED") return t;
        const note = `${settings.upiNotePrefix} ${t.requestNo}`;
        const qrDataUrl = await generateUpiQrDataUrl({
          upiId: settings.upiId,
          payeeName: settings.upiPayeeName,
          amount: t.amount,
          note,
        });
        return {
          ...t,
          payment: {
            upiPayeeName: settings.upiPayeeName,
            amount: t.amount,
            note,
            qrDataUrl,
          },
        };
      })
    );
  }

  const transactions = (txRes.data ?? []).map(mapWalletTransaction);
  const withdrawals = (wdRes.data ?? []).map(mapWithdrawalRequest);
  const balances = computeBalances(transactions, withdrawals);
  const todayIst = getIstDateKey(new Date().toISOString());
  const todayWithdrawalCount = withdrawals.filter(
    (w) => getIstDateKey(w.createdAt) === todayIst
  ).length;

  return {
    tableReady: true,
    topupsReady,
    ...balances,
    todayWithdrawalCount,
    limits,
    savedPayoutUpi,
    transactions,
    withdrawals,
    topups,
  };
}

export async function countPendingWithdrawals(): Promise<number> {
  const sb = getSupabaseAdmin();
  const { count, error } = await sb
    .from("withdrawal_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "PENDING");
  if (error) return 0;
  return count ?? 0;
}

export async function countPendingTopups(): Promise<number> {
  const sb = getSupabaseAdmin();
  const { count, error } = await sb
    .from("wallet_topup_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "PENDING_APPROVAL");
  if (error) return 0;
  return count ?? 0;
}

export async function getTopupRequestById(id: string): Promise<WalletTopupRequest | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("wallet_topup_requests")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    if (isMissingWalletTable(error)) return null;
    throw new Error(error.message);
  }
  return data ? mapWalletTopupRequest(data) : null;
}

export async function listAllWalletTopups(): Promise<WalletTopupRequest[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("wallet_topup_requests")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    if (isMissingWalletTable(error)) return [];
    throw new Error(error.message);
  }
  return (data ?? []).map(mapWalletTopupRequest);
}

export async function createTopupRequest(input: {
  userId: string;
  amount: number;
}): Promise<WalletTopupRequest> {
  const amount = roundMoney(input.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount > 100000) {
    throw new Error("Enter an amount between ₹1 and ₹1,00,000.");
  }

  const year = new Date().getFullYear();
  const shortCode = Math.random().toString(36).slice(2, 6).toUpperCase();
  const requestNo = `TOP-${year}-${shortCode}${Date.now().toString().slice(-3)}`;

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("wallet_topup_requests")
    .insert({
      request_no: requestNo,
      user_id: input.userId,
      amount,
      status: "AWAITING_SCREENSHOT",
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  const settings = await getSettings();
  const note = `${settings.upiNotePrefix} ${requestNo}`;
  const qrDataUrl = await generateUpiQrDataUrl({
    upiId: settings.upiId,
    payeeName: settings.upiPayeeName,
    amount,
    note,
  });

  return {
    ...mapWalletTopupRequest(data),
    payment: {
      upiPayeeName: settings.upiPayeeName,
      amount,
      note,
      qrDataUrl,
    },
  };
}

export async function updateTopupPaymentProof(
  id: string,
  input: {
    utrNumber?: string;
    screenshotPath?: string | null;
    screenshotOriginalName?: string | null;
  }
): Promise<WalletTopupRequest> {
  const sb = getSupabaseAdmin();
  const { data: prev } = await sb
    .from("wallet_topup_requests")
    .select("screenshot_path")
    .eq("id", id)
    .maybeSingle();
  const oldPath = prev?.screenshot_path ? String(prev.screenshot_path) : null;

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    utr_number: input.utrNumber?.trim() || null,
    status: "PENDING_APPROVAL",
    rejection_reason: null,
    updated_at: now,
  };
  if (input.screenshotPath) {
    patch.screenshot_path = input.screenshotPath;
    patch.screenshot_original_name = input.screenshotOriginalName ?? null;
    patch.screenshot_uploaded_at = now;
  }
  const { data, error } = await sb
    .from("wallet_topup_requests")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  if (input.screenshotPath && oldPath && oldPath !== input.screenshotPath) {
    await deleteScreenshot(oldPath);
  }
  return mapWalletTopupRequest(data);
}

export async function adminReviewTopup(input: {
  id: string;
  status: "APPROVED" | "REJECTED";
  rejectionReason?: string;
  adminId: string;
}): Promise<{ request: WalletTopupRequest; credited: boolean }> {
  const sb = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await sb
    .from("wallet_topup_requests")
    .select("*")
    .eq("id", input.id)
    .maybeSingle();
  if (fetchErr) throw new Error(fetchErr.message);
  if (!existing) throw new Error("Top-up request not found.");

  const reqObj = mapWalletTopupRequest(existing);
  if (reqObj.status !== "PENDING_APPROVAL") {
    throw new Error(`This top-up request is already ${reqObj.status.replace("_", " ").toLowerCase()}.`);
  }

  const nowIso = new Date().toISOString();
  const { data: updatedRows, error: updErr } = await sb
    .from("wallet_topup_requests")
    .update({
      status: input.status,
      rejection_reason:
        input.status === "REJECTED"
          ? input.rejectionReason?.trim() ||
            "Payment screenshot could not be verified. Please re-upload a clear screenshot."
          : null,
      reviewed_at: nowIso,
      reviewed_by: input.adminId,
      updated_at: nowIso,
    })
    .eq("id", input.id)
    .eq("status", "PENDING_APPROVAL")
    .select("*");
  if (updErr) throw new Error(updErr.message);
  if (!updatedRows || updatedRows.length === 0) {
    throw new Error("This top-up request was already reviewed.");
  }

  const oldScreenshotPath = existing.screenshot_path
    ? String(existing.screenshot_path)
    : null;

  const updated = mapWalletTopupRequest(updatedRows[0]);
  let credited = false;

  if (input.status === "APPROVED") {
    const utrNote = updated.utrNumber ? ` • UTR: ${updated.utrNumber}` : "";
    const { error: txErr } = await sb.from("wallet_transactions").insert({
      user_id: updated.userId,
      type: "CREDIT",
      source: "TOPUP",
      amount: updated.amount,
      description: `Wallet balance added via UPI (${updated.requestNo}${utrNote})`,
      reference_key: `topup:${updated.id}`,
      created_by: input.adminId,
    });

    if (txErr) {
      if (txErr.code !== "23505" && !txErr.message?.toLowerCase().includes("duplicate")) {
        await sb
          .from("wallet_topup_requests")
          .update({
            status: "PENDING_APPROVAL",
            reviewed_at: null,
            reviewed_by: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", input.id);
        throw new Error(`Failed to credit wallet balance: ${txErr.message}`);
      }
    } else {
      credited = true;
    }
  }

  // Auto-delete payment screenshot from Supabase Storage after final approve/reject
  if (oldScreenshotPath) {
    await deleteScreenshot(oldScreenshotPath);
    await sb
      .from("wallet_topup_requests")
      .update({ screenshot_path: null })
      .eq("id", input.id);
    updated.screenshotFilename = null;
  }

  return { request: updated, credited };
}

/**
 * Safely deducts an exam fee from the student's available wallet balance.
 * Uses unique reference_key = `exam_fee:<registrationId>` so double-debit is impossible.
 */
export async function debitWalletForExam(input: {
  userId: string;
  examId: string;
  examCode: string;
  examTitle: string;
  registrationId: string;
  regNo: string;
  amount: number;
}): Promise<{ transaction: WalletTransaction; newAvailableBalance: number }> {
  const amount = roundMoney(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Invalid exam fee amount.");
  }

  const summary = await getUserWalletSummary(input.userId);
  if (!summary.tableReady) {
    throw new Error("Wallet system is not activated yet. Please pay via UPI QR.");
  }
  if (summary.availableBalance < amount) {
    throw new Error(
      `Insufficient wallet balance. Available: ₹${summary.availableBalance.toLocaleString("en-IN")}, Required: ₹${amount.toLocaleString("en-IN")}. Please add ₹${roundMoney(amount - summary.availableBalance).toLocaleString("en-IN")} more to your wallet.`
    );
  }

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("wallet_transactions")
    .insert({
      user_id: input.userId,
      type: "DEBIT",
      source: "EXAM_FEE",
      amount,
      description: `Exam fee paid via Wallet — ${input.examCode} (${input.examTitle}) • Reg: ${input.regNo}`,
      exam_id: input.examId,
      reference_key: `exam_fee:${input.registrationId}`,
    })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") {
      throw new Error("Exam fee has already been deducted from your wallet.");
    }
    throw new Error(error.message);
  }

  return {
    transaction: mapWalletTransaction(data),
    newAvailableBalance: Math.max(0, roundMoney(summary.availableBalance - amount)),
  };
}

/**
 * Refunds any partial wallet balance already deducted on a registration
 * back to the student's wallet and restores fee_amount to the full remaining payable amount.
 * Uses conditional update (`wallet_amount_used > 0`) so double-refund is impossible.
 */
export async function refundPartialWalletFromRegistration(input: {
  registrationId: string;
  reason?: string;
  actorUserId?: string;
}): Promise<{ refundedAmount: number; newFeeAmount: number; newAvailableBalance: number }> {
  const sb = getSupabaseAdmin();
  const { data: regRow, error: regErr } = await sb
    .from("registrations")
    .select("*")
    .eq("id", input.registrationId)
    .maybeSingle();
  if (regErr) throw new Error(regErr.message);
  if (!regRow) throw new Error("Registration not found.");

  const currentWalletUsed = roundMoney(Number(regRow.wallet_amount_used ?? 0));
  const currentFee = roundMoney(Number(regRow.fee_amount ?? 0));
  if (currentWalletUsed <= 0) {
    const summary = await getUserWalletSummary(String(regRow.user_id));
    return {
      refundedAmount: 0,
      newFeeAmount: currentFee,
      newAvailableBalance: summary.availableBalance,
    };
  }

  const restoredFee = roundMoney(currentFee + currentWalletUsed);
  const nowIso = new Date().toISOString();

  // Atomic conditional reset prevents concurrent double-refunds
  const { data: updatedRows, error: updErr } = await sb
    .from("registrations")
    .update({
      wallet_amount_used: 0,
      fee_amount: restoredFee,
      updated_at: nowIso,
    })
    .eq("id", input.registrationId)
    .eq("wallet_amount_used", currentWalletUsed)
    .select("id");
  if (updErr) throw new Error(updErr.message);
  if (!updatedRows || updatedRows.length === 0) {
    throw new Error("Wallet balance on this registration was already refunded.");
  }

  const regNo = String(regRow.reg_no ?? "");
  const userId = String(regRow.user_id);
  const { error: txErr } = await sb.from("wallet_transactions").insert({
    user_id: userId,
    type: "CREDIT",
    source: "ADMIN_ADJUST",
    amount: currentWalletUsed,
    description:
      input.reason?.trim() ||
      `Wallet split refunded for registration ${regNo}`,
    exam_id: String(regRow.exam_id),
    reference_key: `exam_fee_refund:${input.registrationId}:${Date.now()}`,
    created_by: input.actorUserId ?? null,
  });
  if (txErr) {
    // Roll back registration row if refund credit failed
    await sb
      .from("registrations")
      .update({
        wallet_amount_used: currentWalletUsed,
        fee_amount: currentFee,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.registrationId);
    throw new Error(`Failed to credit refund to wallet: ${txErr.message}`);
  }

  const summary = await getUserWalletSummary(userId);
  return {
    refundedAmount: currentWalletUsed,
    newFeeAmount: restoredFee,
    newAvailableBalance: summary.availableBalance,
  };
}

/**
 * Applies partial (or full) wallet balance to an unpaid/rejected registration.
 * Deducts immediately from wallet to prevent double-spending, stores wallet_amount_used,
 * and updates fee_amount to the remaining UPI payable amount.
 */
export async function applyPartialWalletToRegistration(input: {
  registrationId: string;
  userId: string;
  examId: string;
  examCode: string;
  examTitle: string;
  regNo: string;
  currentFeeAmount: number;
  currentOriginalFee?: number;
  currentWalletUsed: number;
  amountToApply?: number;
}): Promise<{
  walletUsed: number;
  remainingUpiFee: number;
  fullyPaid: boolean;
  newAvailableBalance: number;
}> {
  if (input.currentWalletUsed > 0) {
    throw new Error("Wallet balance is already applied to this registration. Remove it first if you want to change the amount.");
  }

  const summary = await getUserWalletSummary(input.userId);
  if (!summary.tableReady) {
    throw new Error("Wallet system is not activated yet.");
  }
  if (summary.availableBalance <= 0) {
    throw new Error("You have ₹0 available in your wallet.");
  }

  const payable = roundMoney(input.currentFeeAmount);
  if (payable <= 0) {
    throw new Error("No remaining fee left to pay.");
  }

  const maxApplicable = roundMoney(Math.min(summary.availableBalance, payable));
  const requested =
    input.amountToApply !== undefined && Number.isFinite(input.amountToApply)
      ? roundMoney(input.amountToApply)
      : maxApplicable;

  if (requested <= 0 || requested > maxApplicable) {
    throw new Error(`Enter a wallet amount between ₹1 and ₹${maxApplicable.toLocaleString("en-IN")}.`);
  }

  const remainingUpiFee = Math.max(0, roundMoney(payable - requested));
  const fullyPaid = remainingUpiFee === 0;
  const nowIso = new Date().toISOString();
  const sb = getSupabaseAdmin();

  const { error: txErr } = await sb.from("wallet_transactions").insert({
    user_id: input.userId,
    type: "DEBIT",
    source: "EXAM_FEE",
    amount: requested,
    description: fullyPaid
      ? `Exam fee paid via Wallet — ${input.examCode} (${input.examTitle}) • Reg: ${input.regNo}`
      : `Partial wallet split applied — ${input.examCode} • Reg: ${input.regNo} (Remaining ₹${remainingUpiFee} via UPI QR)`,
    exam_id: input.examId,
    reference_key: `exam_fee_split:${input.registrationId}:${Date.now()}`,
  });
  if (txErr) throw new Error(txErr.message);

  const patch: Record<string, unknown> = {
    wallet_amount_used: requested,
    fee_amount: remainingUpiFee,
    original_fee:
      input.currentOriginalFee && input.currentOriginalFee > 0
        ? input.currentOriginalFee
        : payable,
    updated_at: nowIso,
  };
  if (fullyPaid) {
    patch.status = "APPROVED";
    patch.payment_confirmed = true;
    patch.utr_number = `WALLET-${input.regNo}`;
    patch.rejection_reason = null;
    patch.reviewed_at = nowIso;
    patch.reviewed_by = null;
  }

  const { error: updErr } = await sb
    .from("registrations")
    .update(patch)
    .eq("id", input.registrationId)
    .eq("wallet_amount_used", 0);
  if (updErr) {
    // Refund debit if registration update failed
    await sb.from("wallet_transactions").insert({
      user_id: input.userId,
      type: "CREDIT",
      source: "ADMIN_ADJUST",
      amount: requested,
      description: `Auto-reversal for failed wallet split on ${input.regNo}`,
      exam_id: input.examId,
      reference_key: `exam_fee_split_rev:${input.registrationId}:${Date.now()}`,
    });
    throw new Error(
      updErr.message?.includes("wallet_amount_used")
        ? "Please run the latest Supabase SQL migration to enable partial wallet split payments."
        : updErr.message
    );
  }

  return {
    walletUsed: requested,
    remainingUpiFee,
    fullyPaid,
    newAvailableBalance: Math.max(0, roundMoney(summary.availableBalance - requested)),
  };
}

export async function createWithdrawalRequest(input: {
  userId: string;
  amount: number;
  upiId: string;
  accountHolderName?: string;
}): Promise<{ request: WithdrawalRequest; summary: WalletSummary }> {
  const amount = roundMoney(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Please enter a valid redemption amount greater than ₹0.");
  }

  const summary = await getUserWalletSummary(input.userId);
  if (!summary.tableReady) {
    throw new Error(
      "Wallet tables are not initialized yet. Please ask the admin to run the latest Supabase SQL migration."
    );
  }

  const limits = summary.limits ?? (await getRedemptionLimits());
  if (amount < limits.minAmount) {
    throw new Error(
      `Minimum redemption amount is ₹${limits.minAmount.toLocaleString("en-IN")}.`
    );
  }
  if (amount > limits.maxAmount) {
    throw new Error(
      `Maximum single redemption amount is ₹${limits.maxAmount.toLocaleString("en-IN")}.`
    );
  }
  if (
    limits.maxDailyRequests > 0 &&
    (summary.todayWithdrawalCount ?? 0) >= limits.maxDailyRequests
  ) {
    throw new Error(
      `Daily redemption request limit reached (${limits.maxDailyRequests}/day). Please try again tomorrow.`
    );
  }

  if (amount > summary.availableBalance) {
    throw new Error(
      `Insufficient available balance. You can redeem up to ₹${summary.availableBalance.toLocaleString("en-IN")}.`
    );
  }

  const year = new Date().getFullYear();
  const shortCode = Math.random().toString(36).slice(2, 6).toUpperCase();
  const requestNo = `WDR-${year}-${shortCode}${Date.now().toString().slice(-3)}`;

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("withdrawal_requests")
    .insert({
      request_no: requestNo,
      user_id: input.userId,
      amount,
      upi_id: input.upiId.trim(),
      account_holder_name: input.accountHolderName?.trim() || null,
      status: "PENDING",
    })
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  const updatedSummary = await getUserWalletSummary(input.userId);
  return { request: mapWithdrawalRequest(data), summary: updatedSummary };
}

/**
 * Idempotently credits prize winners for a single published exam.
 * Uses unique reference_key = `win:<examId>:<userId>` so republishing NEVER double-credits.
 */
export async function creditExamWinners(examId: string): Promise<number> {
  const [exams, results] = await Promise.all([
    listExams(),
    listResults({ examId }),
  ]);
  const exam = exams.find((e) => e.id === examId);
  if (!exam || !exam.resultsPublished || results.length === 0) return 0;

  const sb = getSupabaseAdmin();
  // Quick probe so missing wallet tables never break result publishing
  const probe = await sb.from("wallet_transactions").select("id").limit(1);
  if (isMissingWalletTable(probe.error)) return 0;

  let creditedCount = 0;
  for (const res of results) {
    const prize = getPrizeForRank(res.rank, exam.prizeTiers, exam.prizeAmount ?? 0);
    if (!prize || prize.amount <= 0) continue;

    const referenceKey = `win:${exam.id}:${res.userId}`;
    const description = `${exam.code} — ${exam.title} (Rank #${res.rank} • ${prize.label})`;

    const { error } = await sb.from("wallet_transactions").insert({
      user_id: res.userId,
      type: "CREDIT",
      source: "EXAM_WIN",
      amount: roundMoney(prize.amount),
      description,
      exam_id: exam.id,
      reference_key: referenceKey,
    });

    if (!error) {
      creditedCount += 1;
    } else if (error.code !== "23505" && !error.message?.toLowerCase().includes("duplicate")) {
      throw new Error(error.message);
    }
  }

  return creditedCount;
}

export async function syncAllPublishedExamWinners(): Promise<{
  examsChecked: number;
  creditedCount: number;
}> {
  const exams = await listExams();
  const published = exams.filter((e) => e.resultsPublished);
  let creditedCount = 0;
  for (const exam of published) {
    creditedCount += await creditExamWinners(exam.id);
  }
  return { examsChecked: published.length, creditedCount };
}

export async function adminCreateManualTransaction(input: {
  userId: string;
  type: WalletTxnType;
  amount: number;
  description: string;
  adminId: string;
}): Promise<WalletTransaction> {
  const amount = roundMoney(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Amount must be greater than ₹0.");
  }

  const summary = await getUserWalletSummary(input.userId);
  if (!summary.tableReady) {
    throw new Error("Wallet tables are not initialized yet. Run the Supabase SQL migration first.");
  }
  if (input.type === "DEBIT" && amount > summary.settledBalance) {
    throw new Error(
      `Cannot debit ₹${amount}. User's settled wallet balance is only ₹${summary.settledBalance}.`
    );
  }

  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("wallet_transactions")
    .insert({
      user_id: input.userId,
      type: input.type,
      source: "ADMIN_ADJUST",
      amount,
      description: input.description.trim(),
      created_by: input.adminId,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return mapWalletTransaction(data);
}

export async function adminReviewWithdrawal(input: {
  id: string;
  status: "APPROVED" | "REJECTED";
  payoutUtr?: string;
  adminNote?: string;
  adminId: string;
}): Promise<{ request: WithdrawalRequest; deducted: boolean }> {
  const sb = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await sb
    .from("withdrawal_requests")
    .select("*")
    .eq("id", input.id)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (!existing) throw new Error("Withdrawal request not found.");

  const reqObj = mapWithdrawalRequest(existing);
  if (reqObj.status !== "PENDING") {
    throw new Error(`This request has already been ${reqObj.status.toLowerCase()}.`);
  }

  if (input.status === "APPROVED") {
    const summary = await getUserWalletSummary(reqObj.userId);
    if (reqObj.amount > summary.settledBalance) {
      throw new Error(
        `Cannot approve: user's current wallet balance (₹${summary.settledBalance}) is less than ₹${reqObj.amount}.`
      );
    }
  }

  const nowIso = new Date().toISOString();
  // Atomic conditional update ensures only ONE concurrent approval can win
  const { data: updatedRows, error: updErr } = await sb
    .from("withdrawal_requests")
    .update({
      status: input.status,
      payout_utr: input.payoutUtr?.trim() || null,
      admin_note: input.adminNote?.trim() || null,
      reviewed_at: nowIso,
      reviewed_by: input.adminId,
      updated_at: nowIso,
    })
    .eq("id", input.id)
    .eq("status", "PENDING")
    .select("*");

  if (updErr) throw new Error(updErr.message);
  if (!updatedRows || updatedRows.length === 0) {
    throw new Error("This request was already processed by another action.");
  }

  const updated = mapWithdrawalRequest(updatedRows[0]);
  let deducted = false;

  if (input.status === "APPROVED") {
    const utrPart = updated.payoutUtr ? ` • UTR: ${updated.payoutUtr}` : "";
    const { error: txErr } = await sb.from("wallet_transactions").insert({
      user_id: updated.userId,
      type: "DEBIT",
      source: "WITHDRAWAL",
      amount: updated.amount,
      description: `Redemption payout approved (${updated.requestNo} to ${updated.upiId}${utrPart})`,
      withdrawal_request_id: updated.id,
      reference_key: `withdrawal:${updated.id}`,
      created_by: input.adminId,
    });

    if (txErr) {
      // Roll back withdrawal status if ledger debit failed (unless duplicate already inserted)
      if (txErr.code !== "23505" && !txErr.message?.toLowerCase().includes("duplicate")) {
        await sb
          .from("withdrawal_requests")
          .update({
            status: "PENDING",
            payout_utr: null,
            reviewed_at: null,
            reviewed_by: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", input.id);
        throw new Error(`Failed to deduct wallet balance: ${txErr.message}`);
      }
    } else {
      deducted = true;
    }
  }

  return { request: updated, deducted };
}

export interface AdminWithdrawalRow extends WithdrawalRequest {
  student: Pick<SafeUser, "id" | "name" | "email" | "mobile" | "college" | "course"> | null;
}

export interface AdminWalletTxnRow extends WalletTransaction {
  student: Pick<SafeUser, "id" | "name" | "email" | "mobile" | "college" | "course"> | null;
}

export interface AdminTopupRow extends WalletTopupRequest {
  student: Pick<SafeUser, "id" | "name" | "email" | "mobile" | "college" | "course"> | null;
}

export interface AdminUserWalletBalance {
  userId: string;
  name: string;
  email: string;
  mobile: string;
  college: string;
  totalWon: number;
  totalTopups: number;
  totalSpentOnExams: number;
  totalCredited: number;
  totalWithdrawn: number;
  totalDebited: number;
  pendingWithdrawal: number;
  settledBalance: number;
  availableBalance: number;
  txnCount: number;
}

export async function getAdminWalletOverview() {
  const sb = getSupabaseAdmin();
  const [txRes, wdRes, topRes, users, utrConflicts] = await Promise.all([
    sb.from("wallet_transactions").select("*").order("created_at", { ascending: false }),
    sb.from("withdrawal_requests").select("*").order("created_at", { ascending: false }),
    sb.from("wallet_topup_requests").select("*").order("created_at", { ascending: false }),
    listUsers(),
    getCrossTableUtrConflicts().catch(() => ({} as Record<string, UtrConflictEntry[]>)),
  ]);

  if (isMissingWalletTable(txRes.error) || isMissingWalletTable(wdRes.error)) {
    return {
      tableReady: false,
      topupsReady: false,
      stats: {
        totalWinningsCredited: 0,
        totalTopupsCredited: 0,
        totalExamFeesFromWallet: 0,
        totalCredits: 0,
        totalWithdrawnApproved: 0,
        pendingRequestsCount: 0,
        pendingAmount: 0,
        pendingTopupsCount: 0,
        pendingTopupsAmount: 0,
        netOutstandingBalance: 0,
      },
      topups: [] as AdminTopupRow[],
      withdrawals: [] as AdminWithdrawalRow[],
      transactions: [] as AdminWalletTxnRow[],
      userBalances: [] as AdminUserWalletBalance[],
      students: users
        .filter((u) => u.role === "student")
        .map((u) => ({ id: u.id, name: u.name, email: u.email, college: u.college ?? "" })),
    };
  }
  if (txRes.error) throw new Error(txRes.error.message);
  if (wdRes.error) throw new Error(wdRes.error.message);

  const topupsReady = !isMissingWalletTable(topRes.error);

  const userMap = new Map(users.map((u) => [u.id, u]));
  const pickStudent = (userId: string) => {
    const u = userMap.get(userId);
    if (!u) return null;
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      mobile: u.mobile,
      college: u.college ?? "—",
      course: u.course ?? "",
    };
  };

  const rawTxns = (txRes.data ?? []).map(mapWalletTransaction);
  const rawWds = (wdRes.data ?? []).map(mapWithdrawalRequest);
  const rawTops =
    topupsReady && !topRes.error ? (topRes.data ?? []).map(mapWalletTopupRequest) : [];

  const topups: AdminTopupRow[] = rawTops.map((t) => ({
    ...t,
    student: pickStudent(t.userId),
  }));

  const withdrawals: AdminWithdrawalRow[] = rawWds.map((w) => ({
    ...w,
    student: pickStudent(w.userId),
  }));

  const transactions: AdminWalletTxnRow[] = rawTxns.map((t) => ({
    ...t,
    student: pickStudent(t.userId),
  }));

  // Aggregate per-user balances
  const txByUser = new Map<string, WalletTransaction[]>();
  const wdByUser = new Map<string, WithdrawalRequest[]>();
  const activeUserIds = new Set<string>();

  for (const t of rawTxns) {
    activeUserIds.add(t.userId);
    const list = txByUser.get(t.userId) ?? [];
    list.push(t);
    txByUser.set(t.userId, list);
  }
  for (const w of rawWds) {
    activeUserIds.add(w.userId);
    const list = wdByUser.get(w.userId) ?? [];
    list.push(w);
    wdByUser.set(w.userId, list);
  }

  let totalWinningsCredited = 0;
  let totalTopupsCredited = 0;
  let totalExamFeesFromWallet = 0;
  let totalCredits = 0;
  let totalWithdrawnApproved = 0;
  let totalDebits = 0;
  let pendingRequestsCount = 0;
  let pendingAmount = 0;
  let pendingTopupsCount = 0;
  let pendingTopupsAmount = 0;

  for (const t of rawTxns) {
    if (t.type === "CREDIT") {
      totalCredits += t.amount;
      if (t.source === "EXAM_WIN") totalWinningsCredited += t.amount;
      if (t.source === "TOPUP") totalTopupsCredited += t.amount;
    } else {
      totalDebits += t.amount;
      if (t.source === "WITHDRAWAL") totalWithdrawnApproved += t.amount;
      if (t.source === "EXAM_FEE") totalExamFeesFromWallet += t.amount;
    }
  }
  for (const w of rawWds) {
    if (w.status === "PENDING") {
      pendingRequestsCount += 1;
      pendingAmount += w.amount;
    }
  }
  for (const tp of rawTops) {
    if (tp.status === "PENDING_APPROVAL") {
      pendingTopupsCount += 1;
      pendingTopupsAmount += tp.amount;
    }
  }

  const userBalances: AdminUserWalletBalance[] = Array.from(activeUserIds)
    .map((uid) => {
      const u = userMap.get(uid);
      const uTx = txByUser.get(uid) ?? [];
      const uWd = wdByUser.get(uid) ?? [];
      const b = computeBalances(uTx, uWd);
      return {
        userId: uid,
        name: u?.name ?? "Student",
        email: u?.email ?? "",
        mobile: u?.mobile ?? "",
        college: u?.college ?? "—",
        ...b,
        txnCount: uTx.length,
      };
    })
    .sort((a, b) => b.availableBalance - a.availableBalance || b.totalWon - a.totalWon);

  return {
    tableReady: true,
    topupsReady,
    stats: {
      totalWinningsCredited: roundMoney(totalWinningsCredited),
      totalTopupsCredited: roundMoney(totalTopupsCredited),
      totalExamFeesFromWallet: roundMoney(totalExamFeesFromWallet),
      totalCredits: roundMoney(totalCredits),
      totalWithdrawnApproved: roundMoney(totalWithdrawnApproved),
      pendingRequestsCount,
      pendingAmount: roundMoney(pendingAmount),
      pendingTopupsCount,
      pendingTopupsAmount: roundMoney(pendingTopupsAmount),
      netOutstandingBalance: Math.max(0, roundMoney(totalCredits - totalDebits)),
    },
    topups,
    withdrawals,
    transactions,
    userBalances,
    utrConflicts,
    students: users
      .filter((u) => u.role === "student")
      .map((u) => ({ id: u.id, name: u.name, email: u.email, college: u.college ?? "" })),
  };
}
