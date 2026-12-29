"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  IndianRupee,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Trophy,
  Wallet,
  XCircle,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/format";
import type { WalletSummary, WithdrawalStatus } from "@/lib/types";

function getWithdrawalBadge(status: WithdrawalStatus): { label: string; cls: string } {
  switch (status) {
    case "APPROVED":
      return {
        label: "Approved & Deducted",
        cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
      };
    case "REJECTED":
      return {
        label: "Rejected (Returned)",
        cls: "border-rose-200 bg-rose-50 text-rose-700",
      };
    case "PENDING":
    default:
      return {
        label: "Pending Admin Approval",
        cls: "border-amber-200 bg-amber-50 text-amber-800",
      };
  }
}

export function WalletTab({ defaultName }: { defaultName?: string }) {
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [amountInput, setAmountInput] = useState("");
  const [upiId, setUpiId] = useState("");
  const [holderName, setHolderName] = useState(defaultName ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const loadWallet = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/wallet", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to load wallet.");
        return;
      }
      setSummary(json as WalletSummary);
    } catch {
      setError("Network error while loading your wallet.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary) return;
    setFormError(null);
    setFormSuccess(null);

    const amt = Number(amountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError("Please enter a valid redemption amount greater than ₹0.");
      return;
    }
    if (amt > summary.availableBalance) {
      setFormError(
        `You can redeem up to ${formatINR(summary.availableBalance)} right now.`
      );
      return;
    }
    if (!upiId.trim()) {
      setFormError("Please enter your UPI ID to receive the payout.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/student/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amt,
          upiId: upiId.trim(),
          accountHolderName: holderName.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error ?? "Could not submit redemption request.");
        return;
      }
      if (json.summary) {
        setSummary(json.summary as WalletSummary);
      } else {
        await loadWallet(true);
      }
      setAmountInput("");
      setFormSuccess(
        `Redemption request ${json.request?.requestNo ?? ""} submitted for ${formatINR(amt)}! It will be auto-deducted from your wallet after admin approval.`
      );
    } catch {
      setFormError("Network error while submitting request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-14 text-sm font-semibold text-slate-600 shadow-sm">
        <Loader2 className="mb-2 h-6 w-6 animate-spin text-[#2B4EFF]" />
        Loading your winnings wallet...
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-700">
        <p>{error ?? "Unable to load wallet."}</p>
        <button
          type="button"
          onClick={() => loadWallet()}
          className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const setPercentAmount = (pct: number) => {
    const val = Math.floor(summary.availableBalance * pct * 100) / 100;
    setAmountInput(val > 0 ? String(val) : "");
    setFormError(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#060B18] via-[#0F1C40] to-[#1E38CC] p-6 text-white shadow-lg sm:p-7">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-amber-300">
            <Wallet className="h-3.5 w-3.5" /> My Winnings Wallet
          </span>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
            Available to Redeem
          </p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {formatINR(summary.availableBalance)}
          </p>
          <p className="mt-1.5 text-xs text-slate-300">
            Settled Balance: <strong className="text-white">{formatINR(summary.settledBalance)}</strong>
            {summary.pendingWithdrawal > 0 && (
              <>
                {" "}• Reserved for Pending Payout:{" "}
                <strong className="text-amber-300">
                  {formatINR(summary.pendingWithdrawal)}
                </strong>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => loadWallet(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Refreshing..." : "Refresh Wallet"}
        </button>
      </div>

      {!summary.tableReady && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Wallet setup is pending database migration by the administrator. Your balances and
            transaction history will appear automatically once activated.
          </span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700">
            <Trophy className="h-4 w-4" /> Total Won
          </div>
          <p className="mt-1.5 text-xl font-extrabold text-[#0B1221]">
            {formatINR(summary.totalWon)}
          </p>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-[#2B4EFF]">
            <IndianRupee className="h-4 w-4" /> Available Now
          </div>
          <p className="mt-1.5 text-xl font-extrabold text-[#0B1221]">
            {formatINR(summary.availableBalance)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-700">
            <Clock className="h-4 w-4" /> Pending Redeem
          </div>
          <p className="mt-1.5 text-xl font-extrabold text-[#0B1221]">
            {formatINR(summary.pendingWithdrawal)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Total Redeemed
          </div>
          <p className="mt-1.5 text-xl font-extrabold text-[#0B1221]">
            {formatINR(summary.totalWithdrawn)}
          </p>
        </div>
      </div>

      {/* Redeem Form */}
      <form
        onSubmit={handleRedeem}
        className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#0B1221]">
              Redeem Your Winning Amount
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Request any amount up to your available balance via UPI. Amount is automatically
              deducted after admin approval &amp; payout transfer.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" /> Safe Ledger Flow
          </span>
        </div>

        {formError && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
            <XCircle className="h-4 w-4 shrink-0" />
            {formError}
          </div>
        )}
        {formSuccess && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {formSuccess}
          </div>
        )}

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Amount to Redeem (₹) *
            </label>
            <input
              type="number"
              min="1"
              step="0.01"
              max={summary.availableBalance || undefined}
              required
              disabled={!summary.tableReady || summary.availableBalance <= 0}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={
                summary.availableBalance > 0
                  ? `Max ₹${summary.availableBalance}`
                  : "No balance available"
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold text-[#0B1221] outline-none focus:border-[#2B4EFF] disabled:bg-slate-50"
            />
            {summary.availableBalance > 0 && (
              <div className="mt-2 flex items-center gap-1.5">
                {[
                  { label: "25%", val: 0.25 },
                  { label: "50%", val: 0.5 },
                  { label: "MAX", val: 1 },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => setPercentAmount(chip.val)}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[10px] font-extrabold text-[#2B4EFF] hover:bg-indigo-100"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Your UPI ID *
            </label>
            <input
              type="text"
              required
              disabled={!summary.tableReady || summary.availableBalance <= 0}
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g., name@okaxis or 9876543210@ybl"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF] disabled:bg-slate-50"
            />
            <p className="mt-1.5 text-[10px] text-slate-400">
              Kept strictly private — visible only to the admin for sending your payout.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Account Holder Name <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              type="text"
              disabled={!summary.tableReady || summary.availableBalance <= 0}
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder="Name registered on UPI"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF] disabled:bg-slate-50"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500">
            If a request is rejected, zero amount is deducted and it returns to your available
            balance immediately.
          </p>
          <button
            type="submit"
            disabled={submitting || !summary.tableReady || summary.availableBalance <= 0}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#1E38CC] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {submitting ? "Submitting Request..." : "Request Redemption"}
          </button>
        </div>
      </form>

      {/* Redemption Requests */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-extrabold text-[#0B1221]">
          Redemption Requests ({summary.withdrawals.length})
        </h2>

        {summary.withdrawals.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
            No redemption requests submitted yet.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {summary.withdrawals.map((req) => {
              const badge = getWithdrawalBadge(req.status);
              return (
                <div
                  key={req.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#0B1221]">
                        {req.requestNo}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      UPI: <strong className="font-mono text-[#0B1221]">{req.upiId}</strong>
                      {req.accountHolderName && ` (${req.accountHolderName})`}
                    </p>
                    {req.payoutUtr && (
                      <p className="mt-1 text-[11px] font-bold text-emerald-700">
                        Payout UTR: <span className="font-mono">{req.payoutUtr}</span>
                      </p>
                    )}
                    {req.adminNote && (
                      <p className="mt-1 text-[11px] text-slate-600">
                        <strong>Admin Note:</strong> {req.adminNote}
                      </p>
                    )}
                    <p className="mt-1 text-[10px] text-slate-400">
                      Requested: {formatDateTime(req.createdAt)}
                      {req.reviewedAt && ` • Reviewed: ${formatDateTime(req.reviewedAt)}`}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-extrabold text-[#0B1221]">
                      {formatINR(req.amount)}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-500">
                      {req.status === "APPROVED"
                        ? "Deducted"
                        : req.status === "PENDING"
                          ? "On Hold"
                          : "Not Deducted"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Complete Transaction History */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-extrabold text-[#0B1221]">
          Wallet Transaction History ({summary.transactions.length})
        </h2>

        {summary.transactions.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
            No wallet transactions yet. Winnings are credited automatically when exam results are
            published!
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
            {summary.transactions.map((tx) => {
              const isCredit = tx.type === "CREDIT";
              return (
                <div
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3.5 hover:bg-slate-50/70"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isCredit
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-[#0B1221] sm:text-sm">
                        {tx.description}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-500">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 uppercase tracking-wide text-slate-600">
                          {tx.source === "EXAM_WIN"
                            ? "Exam Winning"
                            : tx.source === "WITHDRAWAL"
                              ? "Redemption"
                              : "Admin Adjust"}
                        </span>
                        <span>{formatDateTime(tx.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                  <p
                    className={`text-sm font-extrabold sm:text-base ${
                      isCredit ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {isCredit ? "+" : "−"}
                    {formatINR(tx.amount)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
