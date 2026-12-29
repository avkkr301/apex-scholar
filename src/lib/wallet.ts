import { getSupabaseAdmin } from "./supabase";
import { getPrizeForRank } from "./prizes";
import { listExams, listResults, listUsers } from "./repo";
import type {
  SafeUser,
  WalletSummary,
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
    msg.includes("Could not find the table")
  );
}

export function mapWalletTransaction(row: Row): WalletTransaction {
  const type: WalletTxnType = row.type === "DEBIT" ? "DEBIT" : "CREDIT";
  const rawSource = String(row.source ?? "ADMIN_ADJUST");
  const source: WalletTxnSource =
    rawSource === "EXAM_WIN" || rawSource === "WITHDRAWAL" ? rawSource : "ADMIN_ADJUST";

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

function computeBalances(
  transactions: WalletTransaction[],
  withdrawals: WithdrawalRequest[]
) {
  let totalWon = 0;
  let totalCredited = 0;
  let totalWithdrawn = 0;
  let totalDebited = 0;

  for (const txn of transactions) {
    if (txn.type === "CREDIT") {
      totalCredited += txn.amount;
      if (txn.source === "EXAM_WIN") totalWon += txn.amount;
    } else {
      totalDebited += txn.amount;
      if (txn.source === "WITHDRAWAL") totalWithdrawn += txn.amount;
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
    totalCredited: roundMoney(totalCredited),
    totalWithdrawn: roundMoney(totalWithdrawn),
    totalDebited: roundMoney(totalDebited),
    pendingWithdrawal: roundMoney(pendingWithdrawal),
    settledBalance,
    availableBalance,
  };
}

export async function getUserWalletSummary(userId: string): Promise<WalletSummary> {
  const sb = getSupabaseAdmin();
  const [txRes, wdRes] = await Promise.all([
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
  ]);

  if (isMissingWalletTable(txRes.error) || isMissingWalletTable(wdRes.error)) {
    return {
      tableReady: false,
      totalWon: 0,
      totalCredited: 0,
      totalWithdrawn: 0,
      totalDebited: 0,
      pendingWithdrawal: 0,
      settledBalance: 0,
      availableBalance: 0,
      transactions: [],
      withdrawals: [],
    };
  }
  if (txRes.error) throw new Error(txRes.error.message);
  if (wdRes.error) throw new Error(wdRes.error.message);

  const transactions = (txRes.data ?? []).map(mapWalletTransaction);
  const withdrawals = (wdRes.data ?? []).map(mapWithdrawalRequest);
  const balances = computeBalances(transactions, withdrawals);

  return {
    tableReady: true,
    ...balances,
    transactions,
    withdrawals,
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

export interface AdminUserWalletBalance {
  userId: string;
  name: string;
  email: string;
  mobile: string;
  college: string;
  totalWon: number;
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
  const [txRes, wdRes, users] = await Promise.all([
    sb.from("wallet_transactions").select("*").order("created_at", { ascending: false }),
    sb.from("withdrawal_requests").select("*").order("created_at", { ascending: false }),
    listUsers(),
  ]);

  if (isMissingWalletTable(txRes.error) || isMissingWalletTable(wdRes.error)) {
    return {
      tableReady: false,
      stats: {
        totalWinningsCredited: 0,
        totalCredits: 0,
        totalWithdrawnApproved: 0,
        pendingRequestsCount: 0,
        pendingAmount: 0,
        netOutstandingBalance: 0,
      },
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
  let totalCredits = 0;
  let totalWithdrawnApproved = 0;
  let totalDebits = 0;
  let pendingRequestsCount = 0;
  let pendingAmount = 0;

  for (const t of rawTxns) {
    if (t.type === "CREDIT") {
      totalCredits += t.amount;
      if (t.source === "EXAM_WIN") totalWinningsCredited += t.amount;
    } else {
      totalDebits += t.amount;
      if (t.source === "WITHDRAWAL") totalWithdrawnApproved += t.amount;
    }
  }
  for (const w of rawWds) {
    if (w.status === "PENDING") {
      pendingRequestsCount += 1;
      pendingAmount += w.amount;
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
    stats: {
      totalWinningsCredited: roundMoney(totalWinningsCredited),
      totalCredits: roundMoney(totalCredits),
      totalWithdrawnApproved: roundMoney(totalWithdrawnApproved),
      pendingRequestsCount,
      pendingAmount: roundMoney(pendingAmount),
      netOutstandingBalance: Math.max(0, roundMoney(totalCredits - totalDebits)),
    },
    withdrawals,
    transactions,
    userBalances,
    students: users
      .filter((u) => u.role === "student")
      .map((u) => ({ id: u.id, name: u.name, email: u.email, college: u.college ?? "" })),
  };
}
