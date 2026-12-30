"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  IndianRupee,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Trophy,
  Upload,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/format";
import { compressScreenshot } from "@/lib/image-compress";
import { ReferralCard } from "./ReferralCard";
import type {
  WalletSummary,
  WalletTopupRequest,
  WalletTopupStatus,
  WalletTxnSource,
  WithdrawalStatus,
} from "@/lib/types";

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

function getTopupBadge(status: WalletTopupStatus): { label: string; cls: string } {
  switch (status) {
    case "APPROVED":
      return {
        label: "Approved & Credited",
        cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
      };
    case "PENDING_APPROVAL":
      return {
        label: "Pending Admin Verification",
        cls: "border-indigo-200 bg-indigo-50 text-[#2B4EFF]",
      };
    case "REJECTED":
      return {
        label: "Rejected — Re-upload",
        cls: "border-rose-200 bg-rose-50 text-rose-700",
      };
    case "AWAITING_SCREENSHOT":
    default:
      return {
        label: "Awaiting Screenshot",
        cls: "border-amber-200 bg-amber-50 text-amber-800",
      };
  }
}

function getSourceLabel(source: WalletTxnSource): string {
  switch (source) {
    case "EXAM_WIN":
      return "Exam Winning";
    case "TOPUP":
      return "Added via UPI";
    case "EXAM_FEE":
      return "Exam Fee (Wallet)";
    case "COURSE_FEE":
      return "Course Fee (Wallet)";
    case "REFERRAL_BONUS":
      return "Referral Bonus";
    case "WITHDRAWAL":
      return "Redemption";
    case "ADMIN_ADJUST":
    default:
      return "Admin Adjust";
  }
}

export function WalletTab({
  defaultName,
  onBalanceChange,
}: {
  defaultName?: string;
  onBalanceChange?: (newBalance: number) => void;
}) {
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<"topup" | "redeem">("topup");

  // Add Balance (Top-Up) state
  const [topupAmountInput, setTopupAmountInput] = useState("");
  const [creatingTopup, setCreatingTopup] = useState(false);
  const [topupError, setTopupError] = useState<string | null>(null);
  const [topupSuccess, setTopupSuccess] = useState<string | null>(null);
  const [proofModal, setProofModal] = useState<WalletTopupRequest | null>(null);
  const [proofConfirmed, setProofConfirmed] = useState(false);
  const [proofUtr, setProofUtr] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);

  // Redeem state
  const [amountInput, setAmountInput] = useState("");
  const [upiId, setUpiId] = useState("");
  const [holderName, setHolderName] = useState(defaultName ?? "");
  const [savingUpi, setSavingUpi] = useState(false);
  const [upiSaveMsg, setUpiSaveMsg] = useState<string | null>(null);
  const [upiSaveErr, setUpiSaveErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const onBalanceChangeRef = useRef(onBalanceChange);
  useEffect(() => {
    onBalanceChangeRef.current = onBalanceChange;
  }, [onBalanceChange]);

  const applySummary = useCallback((next: WalletSummary) => {
    setSummary(next);
    if (next.savedPayoutUpi?.upiId) {
      setUpiId((prev) => prev || next.savedPayoutUpi!.upiId || "");
      if (next.savedPayoutUpi.accountHolderName) {
        setHolderName((prev) => prev || next.savedPayoutUpi!.accountHolderName || "");
      }
    }
    onBalanceChangeRef.current?.(next.availableBalance);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("apex:refresh-notifications"));
    }
  }, []);

  const handleSaveDefaultUpi = async () => {
    setUpiSaveMsg(null);
    setUpiSaveErr(null);
    if (!upiId.trim()) {
      setUpiSaveErr("Enter a UPI ID first.");
      return;
    }
    setSavingUpi(true);
    try {
      const res = await fetch("/api/student/payout-upi", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          upiId: upiId.trim(),
          accountHolderName: holderName.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setUpiSaveErr(json.error ?? "Failed to save default UPI ID.");
        return;
      }
      setSummary((prev) =>
        prev ? { ...prev, savedPayoutUpi: json.savedPayoutUpi } : prev
      );
      setUpiSaveMsg("Default payout UPI ID saved securely!");
    } catch {
      setUpiSaveErr("Network error while saving UPI ID.");
    } finally {
      setSavingUpi(false);
    }
  };

  const loadWallet = useCallback(
    async (isRefresh = false, silent = false) => {
      if (isRefresh && !silent) setRefreshing(true);
      else if (!isRefresh && !silent) setLoading(true);
      if (!silent) setError(null);
      try {
        const res = await fetch("/api/student/wallet", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) {
          if (!silent) setError(json.error ?? "Failed to load wallet.");
          return;
        }
        applySummary(json as WalletSummary);
      } catch {
        if (!silent) setError("Network error while loading your wallet.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applySummary]
  );

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  // Silent background auto-sync while tab is visible & proof modal is closed
  useEffect(() => {
    const syncQuietly = () => {
      if (document.visibilityState !== "visible") return;
      if (proofModal) return;
      loadWallet(true, true);
    };
    const interval = window.setInterval(syncQuietly, 20_000);
    window.addEventListener("focus", syncQuietly);
    document.addEventListener("visibilitychange", syncQuietly);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", syncQuietly);
      document.removeEventListener("visibilitychange", syncQuietly);
    };
  }, [loadWallet, proofModal]);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    };
  }, [proofPreviewUrl]);

  const openProofModal = (req: WalletTopupRequest) => {
    if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    setProofModal(req);
    setProofConfirmed(false);
    setProofUtr(req.utrNumber ?? "");
    setProofFile(null);
    setProofPreviewUrl(null);
    setProofError(null);
  };

  const handleStartTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    setTopupError(null);
    setTopupSuccess(null);
    const amt = Number(topupAmountInput);
    if (!Number.isFinite(amt) || amt < 1 || amt > 100000) {
      setTopupError("Enter a valid amount between ₹1 and ₹1,00,000.");
      return;
    }

    setCreatingTopup(true);
    try {
      const res = await fetch("/api/student/wallet/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amt }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTopupError(json.error ?? "Failed to generate payment QR.");
        return;
      }
      if (json.summary) applySummary(json.summary as WalletSummary);
      setTopupAmountInput("");
      if (json.request) {
        openProofModal(json.request as WalletTopupRequest);
      }
    } catch {
      setTopupError("Network error while generating payment QR.");
    } finally {
      setCreatingTopup(false);
    }
  };

  const handleUploadTopupProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofModal) return;
    setProofError(null);
    if (!proofConfirmed) {
      setProofError("Please tick the checkbox confirming you completed the UPI payment.");
      return;
    }

    setUploadingProof(true);
    try {
      const fd = new FormData();
      fd.append("paymentConfirmed", "true");
      if (proofUtr.trim()) fd.append("utrNumber", proofUtr.trim());
      if (proofFile) {
        const { file: optimizedFile } =
          proofFile.size > 500 * 1024
            ? await compressScreenshot(proofFile, 1400, 0.82, 500 * 1024)
            : { file: proofFile };
        if (optimizedFile.size > 4 * 1024 * 1024) {
          setProofError("Screenshot is still over 4 MB after compression. Please crop or choose a smaller image.");
          return;
        }
        fd.append("screenshot", optimizedFile);
      }

      const res = await fetch(`/api/student/wallet/topup/${proofModal.id}/proof`, {
        method: "POST",
        body: fd,
      });
      const rawText = await res.text();
      let json: { error?: string; summary?: WalletSummary } = {};
      try {
        json = rawText ? JSON.parse(rawText) : {};
      } catch {
        if (res.status === 413) {
          setProofError("Screenshot is too large (max 4 MB). Please crop or pick a smaller image.");
        } else {
          setProofError(`Upload failed (HTTP ${res.status}). Please try again.`);
        }
        return;
      }
      if (!res.ok) {
        setProofError(json.error ?? `Upload failed (HTTP ${res.status}).`);
        return;
      }
      if (json.summary) applySummary(json.summary as WalletSummary);
      setTopupSuccess(
        `Proof submitted for ${proofModal.requestNo} (${formatINR(proofModal.amount)})! Balance will be credited automatically once the admin verifies & approves.`
      );
      setProofModal(null);
    } catch (err) {
      setProofError(
        err instanceof Error && err.message
          ? `Upload error: ${err.message}`
          : "Connection failed while uploading screenshot. Please check your internet and try again."
      );
    } finally {
      setUploadingProof(false);
    }
  };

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
      if (json.summary) applySummary(json.summary as WalletSummary);
      else await loadWallet(true);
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
        Loading your wallet...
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

  const topups = summary.topups ?? [];
  const setPercentAmount = (pct: number) => {
    const val = Math.floor(summary.availableBalance * pct * 100) / 100;
    setAmountInput(val > 0 ? String(val) : "");
    setFormError(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#060B18] via-[#0F1C40] to-[#1E38CC] p-5 text-white shadow-lg sm:p-7">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-amber-300">
            <Wallet className="h-3.5 w-3.5 shrink-0" /> My Wallet (Add, Enroll &amp; Redeem)
          </span>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
            Available Balance
          </p>
          <p className="mt-1 break-words text-2xl font-extrabold tracking-tight tabular-nums sm:text-4xl">
            {formatINR(summary.availableBalance)}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            Use instantly to enroll in any exam without uploading screenshots, or redeem via UPI!
            {summary.pendingWithdrawal > 0 && (
              <>
                {" "}• Reserved for Pending Payout:{" "}
                <strong className="whitespace-nowrap text-amber-300 tabular-nums">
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
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-60"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Syncing..." : "Live Sync"}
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
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <div className="min-w-0 rounded-2xl border border-emerald-200 bg-white p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 sm:text-xs">
            <Trophy className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            <span className="truncate">Total Won</span>
          </div>
          <p
            title={formatINR(summary.totalWon)}
            className="mt-1.5 truncate text-base font-extrabold tabular-nums text-[#0B1221] sm:text-xl"
          >
            {formatINR(summary.totalWon)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-indigo-200 bg-white p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#2B4EFF] sm:text-xs">
            <Plus className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            <span className="truncate">Total Added (UPI)</span>
          </div>
          <p
            title={formatINR(summary.totalTopups ?? 0)}
            className="mt-1.5 truncate text-base font-extrabold tabular-nums text-[#0B1221] sm:text-xl"
          >
            {formatINR(summary.totalTopups ?? 0)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-amber-200 bg-white p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 sm:text-xs">
            <IndianRupee className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            <span className="truncate">Spent on Exams</span>
          </div>
          <p
            title={formatINR(summary.totalSpentOnExams ?? 0)}
            className="mt-1.5 truncate text-base font-extrabold tabular-nums text-[#0B1221] sm:text-xl"
          >
            {formatINR(summary.totalSpentOnExams ?? 0)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 sm:text-xs">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 sm:h-4 sm:w-4" />
            <span className="truncate">Total Redeemed</span>
          </div>
          <p
            title={formatINR(summary.totalWithdrawn)}
            className="mt-1.5 truncate text-base font-extrabold tabular-nums text-[#0B1221] sm:text-xl"
          >
            {formatINR(summary.totalWithdrawn)}
          </p>
        </div>
      </div>

      {/* Action Switcher: Add Balance vs Redeem */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-100 pb-4">
          <button
            type="button"
            onClick={() => setActionMode("topup")}
            className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-extrabold transition sm:flex-none ${
              actionMode === "topup"
                ? "bg-[#2B4EFF] text-white shadow-sm"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <QrCode className="h-4 w-4 shrink-0" /> Add Balance via UPI QR
          </button>
          <button
            type="button"
            onClick={() => setActionMode("redeem")}
            className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-extrabold transition sm:flex-none ${
              actionMode === "redeem"
                ? "bg-[#0B1221] text-white shadow-sm"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Send className="h-4 w-4 shrink-0" /> Redeem Winning Amount
          </button>
        </div>

        {actionMode === "topup" ? (
          <form onSubmit={handleStartTopup} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-[#0B1221]">
                  Add Balance to Wallet
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Pay using Google Pay / PhonePe / Paytm QR and upload your screenshot. Once the
                  admin approves, the balance is credited to your wallet for instant exam
                  enrollments or redemption.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-[#2B4EFF]">
                <ShieldCheck className="h-3.5 w-3.5" /> Verified Credit
              </span>
            </div>

            {summary.topupsReady === false && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900">
                Top-up table migration is pending in Supabase. Please run the latest SQL update.
              </div>
            )}

            {topupError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                <XCircle className="h-4 w-4 shrink-0" />
                {topupError}
              </div>
            )}
            {topupSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {topupSuccess}
              </div>
            )}

            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[200px] flex-1 max-w-xs">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Amount to Add (₹) *
                </label>
                <input
                  type="number"
                  min="1"
                  max="100000"
                  step="1"
                  required
                  disabled={!summary.tableReady || summary.topupsReady === false}
                  value={topupAmountInput}
                  onChange={(e) => setTopupAmountInput(e.target.value)}
                  placeholder="Enter amount (e.g. 500)"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold text-[#0B1221] outline-none focus:border-[#2B4EFF] disabled:bg-slate-50"
                />
              </div>
              <button
                type="submit"
                disabled={creatingTopup || !summary.tableReady || summary.topupsReady === false}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#1E38CC] disabled:opacity-50"
              >
                {creatingTopup ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <QrCode className="h-4 w-4" />
                )}
                {creatingTopup ? "Generating QR..." : "Generate Payment QR"}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-400">Quick amounts:</span>
              {[100, 200, 500, 1000, 2000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setTopupAmountInput(String(amt));
                    setTopupError(null);
                  }}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-extrabold text-[#2B4EFF] hover:bg-indigo-100"
                >
                  +₹{amt.toLocaleString("en-IN")}
                </button>
              ))}
            </div>
          </form>
        ) : (
          <form onSubmit={handleRedeem} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-[#0B1221]">
                  Redeem Your Balance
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
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                <XCircle className="h-4 w-4 shrink-0" />
                {formError}
              </div>
            )}
            {formSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {formSuccess}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] font-semibold text-slate-600">
              <span>
                Min: <strong className="text-[#0B1221]">{formatINR(summary.limits?.minAmount ?? 1)}</strong>
              </span>
              <span>•</span>
              <span>
                Max: <strong className="text-[#0B1221]">{formatINR(summary.limits?.maxAmount ?? 50000)}</strong>
              </span>
              {(summary.limits?.maxDailyRequests ?? 0) > 0 && (
                <>
                  <span>•</span>
                  <span>
                    Daily Limit:{" "}
                    <strong className="text-[#0B1221]">
                      {summary.todayWithdrawalCount ?? 0}/{summary.limits?.maxDailyRequests}
                    </strong>{" "}
                    used today
                  </span>
                </>
              )}
              {summary.savedPayoutUpi?.upiId && (
                <>
                  <span>•</span>
                  <span className="text-emerald-700 font-bold">
                    Saved UPI: <span className="font-mono">{summary.savedPayoutUpi.upiId}</span>
                  </span>
                </>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-3">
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
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingUpi || !upiId.trim()}
                    onClick={handleSaveDefaultUpi}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[10px] font-extrabold text-[#2B4EFF] hover:bg-indigo-100 disabled:opacity-50"
                  >
                    {savingUpi ? "Saving..." : summary.savedPayoutUpi?.upiId ? "Update Saved UPI" : "Save as Default UPI"}
                  </button>
                  {summary.savedPayoutUpi && !summary.savedPayoutUpi.canChange && summary.savedPayoutUpi.nextChangeAt && (
                    <span className="text-[10px] font-semibold text-amber-700">
                      Locked until {formatDateTime(summary.savedPayoutUpi.nextChangeAt)}
                    </span>
                  )}
                </div>
                {upiSaveMsg && (
                  <p className="mt-1 text-[10px] font-bold text-emerald-700">{upiSaveMsg}</p>
                )}
                {upiSaveErr && (
                  <p className="mt-1 text-[10px] font-bold text-rose-600">{upiSaveErr}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-500">
                If a request is rejected, zero amount is deducted and it returns to your available
                balance immediately.
              </p>
              <button
                type="submit"
                disabled={submitting || !summary.tableReady || summary.availableBalance <= 0}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B1221] px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#2B4EFF] disabled:cursor-not-allowed disabled:opacity-50"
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
        )}
      </div>

      {/* Add Balance Requests */}
      {topups.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-extrabold text-[#0B1221]">
            Add Balance Requests ({topups.length})
          </h2>
          <div className="mt-4 space-y-3">
            {topups.map((tp) => {
              const badge = getTopupBadge(tp.status);
              const canUpload =
                tp.status === "AWAITING_SCREENSHOT" || tp.status === "REJECTED";
              return (
                <div
                  key={tp.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#0B1221]">
                        {tp.requestNo}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Requested: {formatDateTime(tp.createdAt)}
                      {tp.utrNumber && (
                        <>
                          {" "}• UTR: <span className="font-mono font-semibold text-slate-700">{tp.utrNumber}</span>
                        </>
                      )}
                    </p>
                    {tp.rejectionReason && (
                      <p className="mt-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
                        Admin Note: {tp.rejectionReason}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {tp.screenshotFilename && (
                      <a
                        href={`/api/uploads/${tp.screenshotFilename}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        <ExternalLink className="h-3 w-3" /> Proof
                      </a>
                    )}
                    {canUpload && tp.payment && (
                      <button
                        type="button"
                        onClick={() => openProofModal(tp)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1E38CC]"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {tp.status === "REJECTED" ? "Re-upload Proof" : "Pay & Upload Proof"}
                      </button>
                    )}
                    <p className="shrink-0 whitespace-nowrap text-base font-extrabold tabular-nums text-[#0B1221] sm:text-lg">
                      {formatINR(tp.amount)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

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
                    <p className="shrink-0 whitespace-nowrap text-base font-extrabold tabular-nums text-[#0B1221] sm:text-lg">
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
            No wallet transactions yet. Add balance via UPI or earn winnings from published exams!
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
                          {getSourceLabel(tx.source)}
                        </span>
                        <span>{formatDateTime(tx.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                  <p
                    className={`shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums sm:text-base ${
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

      {/* Student Referral Link & Wallet Credit Card */}
      <ReferralCard onBonusCredited={() => loadWallet(true, true)} />

      {/* TOP-UP QR & SCREENSHOT UPLOAD MODAL */}
      {proofModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-[#0B1221]">
                  Add {formatINR(proofModal.amount)} via UPI QR
                </h3>
                <p className="font-mono text-xs text-[#2B4EFF]">
                  Request No.: {proofModal.requestNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofModal(null)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {proofModal.rejectionReason && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                Previous proof rejected: {proofModal.rejectionReason}
              </div>
            )}

            {proofModal.payment && (
              <div className="mt-4 flex flex-col items-center rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 text-center">
                <p className="text-xs font-bold text-slate-700">
                  Scan using Google Pay, PhonePe, Paytm, or any UPI app
                </p>
                <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={proofModal.payment.qrDataUrl}
                    alt="Admin UPI Payment QR Code"
                    className="h-48 w-48 object-contain"
                  />
                </div>
                <p className="mt-2.5 text-sm font-extrabold text-[#0B1221]">
                  Payee: {proofModal.payment.upiPayeeName}
                </p>
                <p className="mt-0.5 text-lg font-extrabold text-[#2B4EFF]">
                  {formatINR(proofModal.amount)}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                  Note: {proofModal.payment.note}
                </p>
              </div>
            )}

            <form onSubmit={handleUploadTopupProof} className="mt-4 space-y-3.5">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={proofConfirmed}
                  onChange={(e) => setProofConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#2B4EFF]"
                />
                <span>
                  I confirm that I have paid <strong>{formatINR(proofModal.amount)}</strong> using
                  the UPI QR code above.
                </span>
              </label>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  UTR / Transaction Ref. No. <span className="font-normal text-slate-400">(Recommended)</span>
                </label>
                <input
                  type="text"
                  value={proofUtr}
                  onChange={(e) => setProofUtr(e.target.value)}
                  placeholder="12-digit UPI UTR number"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-mono outline-none focus:border-[#2B4EFF]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Upload Payment Screenshot{" "}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={async (e) => {
                    const f = e.target.files?.[0] ?? null;
                    if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
                    if (!f) {
                      setProofFile(null);
                      setProofPreviewUrl(null);
                      return;
                    }
                    // Pre-compress in background silently if > 500 KB
                    setProofPreviewUrl(URL.createObjectURL(f));
                    const { file: ready } =
                      f.size > 500 * 1024
                        ? await compressScreenshot(f, 1400, 0.82, 500 * 1024)
                        : { file: f };
                    setProofFile(ready);
                    setProofError(null);
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1 file:text-xs file:font-bold file:text-[#2B4EFF]"
                />
                {proofPreviewUrl && (
                  <div className="mt-2 inline-block rounded-xl border border-slate-200 bg-slate-50 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={proofPreviewUrl}
                      alt="Screenshot preview"
                      className="max-h-36 rounded-lg object-contain"
                    />
                  </div>
                )}
              </div>

              {proofError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                  <XCircle className="h-4 w-4 shrink-0" />
                  {proofError}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={uploadingProof}
                  onClick={() => {
                    setProofModal(null);
                    setTopupSuccess(
                      `Top-up request ${proofModal.requestNo} saved! You can upload your screenshot anytime from Add Balance Requests below.`
                    );
                  }}
                  className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Upload Later
                </button>
                <button
                  type="submit"
                  disabled={uploadingProof}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {uploadingProof ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {uploadingProof ? "Submitting..." : "Submit Proof"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
