"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  IndianRupee,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  RotateCw,
  Search,
  Sparkles,
  Users,
  Wallet,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/format";
import type { UtrConflictEntry, WalletTopupStatus, WithdrawalStatus } from "@/lib/types";
import type {
  AdminTopupRow,
  AdminUserWalletBalance,
  AdminWalletTxnRow,
  AdminWithdrawalRow,
} from "@/lib/wallet";

interface AdminWalletOverviewData {
  tableReady: boolean;
  topupsReady?: boolean;
  stats: {
    totalWinningsCredited: number;
    totalTopupsCredited: number;
    totalExamFeesFromWallet: number;
    totalCredits: number;
    totalWithdrawnApproved: number;
    pendingRequestsCount: number;
    pendingAmount: number;
    pendingTopupsCount: number;
    pendingTopupsAmount: number;
    netOutstandingBalance: number;
  };
  topups: AdminTopupRow[];
  withdrawals: AdminWithdrawalRow[];
  transactions: AdminWalletTxnRow[];
  userBalances: AdminUserWalletBalance[];
  utrConflicts?: Record<string, UtrConflictEntry[]>;
  students: { id: string; name: string; email: string; college: string }[];
}

type WalletSubTab = "topups" | "withdrawals" | "transactions" | "balances";

function getWithdrawalBadge(status: WithdrawalStatus): { label: string; cls: string } {
  switch (status) {
    case "APPROVED":
      return {
        label: "Approved & Deducted",
        cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
      };
    case "REJECTED":
      return {
        label: "Rejected",
        cls: "border-rose-200 bg-rose-50 text-rose-700",
      };
    case "PENDING":
    default:
      return {
        label: "Pending",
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
        label: "Pending Verification",
        cls: "border-amber-200 bg-amber-50 text-amber-800",
      };
    case "REJECTED":
      return {
        label: "Rejected",
        cls: "border-rose-200 bg-rose-50 text-rose-700",
      };
    case "AWAITING_SCREENSHOT":
    default:
      return {
        label: "Awaiting Screenshot",
        cls: "border-slate-200 bg-slate-100 text-slate-600",
      };
  }
}

export function AdminWalletTab({ onChanged }: { onChanged?: () => void }) {
  const [data, setData] = useState<AdminWalletOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<WalletSubTab>("topups");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncingWinners, setSyncingWinners] = useState(false);

  // Filters
  const [tpFilter, setTpFilter] = useState<"ALL" | WalletTopupStatus>("ALL");
  const [tpSearch, setTpSearch] = useState("");
  const [wdFilter, setWdFilter] = useState<"ALL" | WithdrawalStatus>("ALL");
  const [wdSearch, setWdSearch] = useState("");
  const [txTypeFilter, setTxTypeFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL");
  const [txUserFilter, setTxUserFilter] = useState<string>("ALL");
  const [txSearch, setTxSearch] = useState("");
  const [balSearch, setBalSearch] = useState("");

  // Top-up Screenshot & Review Modal
  const [topupProofModal, setTopupProofModal] = useState<AdminTopupRow | null>(null);
  const [imgZoom, setImgZoom] = useState(1);
  const [imgRotate, setImgRotate] = useState(0);
  const [topupRejectModal, setTopupRejectModal] = useState<AdminTopupRow | null>(null);
  const [topupRejectReason, setTopupRejectReason] = useState("");
  const [topupBusyId, setTopupBusyId] = useState<string | null>(null);

  // Withdrawal Review Modal
  const [reviewTarget, setReviewTarget] = useState<AdminWithdrawalRow | null>(null);
  const [reviewAction, setReviewAction] = useState<"APPROVED" | "REJECTED">("APPROVED");
  const [payoutUtr, setPayoutUtr] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  // Manual Adjust Modal
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustUserId, setAdjustUserId] = useState("");
  const [adjustType, setAdjustType] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustDesc, setAdjustDesc] = useState("");
  const [adjustBusy, setAdjustBusy] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    if (!silent) setError(null);
    try {
      const res = await fetch("/api/admin/wallet", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        if (!silent) setError(json.error ?? "Failed to load wallet data.");
        return;
      }
      setData(json as AdminWalletOverviewData);
    } catch {
      if (!silent) setError("Network error while loading wallet overview.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Silent background auto-sync while tab is visible & no review modal is open
  useEffect(() => {
    const syncQuietly = () => {
      if (document.visibilityState !== "visible") return;
      if (topupProofModal || topupRejectModal || reviewTarget || adjustOpen) return;
      loadData(true);
    };
    const interval = window.setInterval(syncQuietly, 20_000);
    window.addEventListener("focus", syncQuietly);
    document.addEventListener("visibilitychange", syncQuietly);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", syncQuietly);
      document.removeEventListener("visibilitychange", syncQuietly);
    };
  }, [adjustOpen, loadData, reviewTarget, topupProofModal, topupRejectModal]);

  const handleSyncWinners = async () => {
    setSyncingWinners(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/wallet/sync-winners", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to sync published exam winners.");
        return;
      }
      setMessage(
        `Checked ${json.examsChecked} published exam(s) — credited ${json.creditedCount} new winner wallet payout(s)!`
      );
      await loadData();
      onChanged?.();
    } catch {
      setError("Network error while syncing winners.");
    } finally {
      setSyncingWinners(false);
    }
  };

  const handleModerateTopup = async (
    req: AdminTopupRow,
    status: "APPROVED" | "REJECTED",
    reason?: string
  ) => {
    setTopupBusyId(req.id);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/wallet/topups/${req.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, rejectionReason: reason }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to process top-up request.");
        return;
      }
      // Instant optimistic update — zero lag while background sync reconciles
      setData((prev) => {
        if (!prev) return prev;
        const wasPending = req.status === "PENDING_APPROVAL";
        return {
          ...prev,
          stats: {
            ...prev.stats,
            pendingTopupsCount: wasPending
              ? Math.max(0, prev.stats.pendingTopupsCount - 1)
              : prev.stats.pendingTopupsCount,
            totalTopupsCredited:
              status === "APPROVED"
                ? prev.stats.totalTopupsCredited + req.amount
                : prev.stats.totalTopupsCredited,
          },
          topups: prev.topups.map((t) =>
            t.id === req.id
              ? {
                  ...t,
                  status,
                  screenshotFilename: null,
                  rejectionReason: status === "REJECTED" ? reason ?? null : null,
                }
              : t
          ),
        };
      });
      setTopupProofModal(null);
      setTopupRejectModal(null);
      setTopupRejectReason("");
      setMessage(
        status === "APPROVED"
          ? `Approved ${req.requestNo} and credited +${formatINR(req.amount)} to ${req.student?.name ?? "student"}'s wallet!`
          : `Rejected ${req.requestNo}. No balance was credited.`
      );
      loadData(true);
      onChanged?.();
    } catch {
      setError("Network error while processing top-up.");
    } finally {
      setTopupBusyId(null);
    }
  };

  const openReviewModal = (req: AdminWithdrawalRow, action: "APPROVED" | "REJECTED") => {
    setReviewTarget(req);
    setReviewAction(action);
    setPayoutUtr("");
    setAdminNote("");
    setError(null);
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/wallet/withdrawals/${reviewTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: reviewAction,
          payoutUtr: reviewAction === "APPROVED" ? payoutUtr.trim() || undefined : undefined,
          adminNote: adminNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to process redemption request.");
        return;
      }
      // Instant optimistic update — zero lag while background sync reconciles
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          stats: {
            ...prev.stats,
            pendingRequestsCount: Math.max(0, prev.stats.pendingRequestsCount - 1),
            totalWithdrawnApproved:
              reviewAction === "APPROVED"
                ? prev.stats.totalWithdrawnApproved + reviewTarget.amount
                : prev.stats.totalWithdrawnApproved,
          },
          withdrawals: prev.withdrawals.map((w) =>
            w.id === reviewTarget.id
              ? {
                  ...w,
                  status: reviewAction,
                  payoutUtr: reviewAction === "APPROVED" ? payoutUtr.trim() || null : null,
                  adminNote: adminNote.trim() || null,
                }
              : w
          ),
        };
      });
      setMessage(
        reviewAction === "APPROVED"
          ? `Approved ${reviewTarget.requestNo} (${formatINR(reviewTarget.amount)}) and auto-deducted from ${reviewTarget.student?.name ?? "student"}'s wallet!`
          : `Rejected ${reviewTarget.requestNo}. No amount was deducted.`
      );
      setReviewTarget(null);
      loadData(true);
      onChanged?.();
    } catch {
      setError("Network error while processing request.");
    } finally {
      setReviewBusy(false);
    }
  };

  const handleManualAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjustBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/wallet/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: adjustUserId,
          type: adjustType,
          amount: Number(adjustAmount),
          description: adjustDesc.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to adjust wallet.");
        return;
      }
      setMessage(
        `Wallet ${adjustType === "CREDIT" ? "credited" : "debited"} ${formatINR(Number(adjustAmount))} successfully!`
      );
      setAdjustOpen(false);
      setAdjustAmount("");
      setAdjustDesc("");
      await loadData();
      onChanged?.();
    } catch {
      setError("Network error while adjusting wallet.");
    } finally {
      setAdjustBusy(false);
    }
  };

  const filteredTopups = useMemo(() => {
    if (!data) return [];
    const q = tpSearch.trim().toLowerCase();
    return (data.topups ?? []).filter((t) => {
      if (tpFilter !== "ALL" && t.status !== tpFilter) return false;
      if (!q) return true;
      return (
        t.requestNo.toLowerCase().includes(q) ||
        (t.utrNumber ?? "").toLowerCase().includes(q) ||
        (t.student?.name ?? "").toLowerCase().includes(q) ||
        (t.student?.email ?? "").toLowerCase().includes(q)
      );
    });
  }, [data, tpFilter, tpSearch]);

  const filteredWithdrawals = useMemo(() => {
    if (!data) return [];
    const q = wdSearch.trim().toLowerCase();
    return data.withdrawals.filter((w) => {
      if (wdFilter !== "ALL" && w.status !== wdFilter) return false;
      if (!q) return true;
      return (
        w.requestNo.toLowerCase().includes(q) ||
        w.upiId.toLowerCase().includes(q) ||
        (w.student?.name ?? "").toLowerCase().includes(q) ||
        (w.student?.email ?? "").toLowerCase().includes(q) ||
        (w.payoutUtr ?? "").toLowerCase().includes(q)
      );
    });
  }, [data, wdFilter, wdSearch]);

  const filteredTxns = useMemo(() => {
    if (!data) return [];
    const q = txSearch.trim().toLowerCase();
    return data.transactions.filter((t) => {
      if (txTypeFilter !== "ALL" && t.type !== txTypeFilter) return false;
      if (txUserFilter !== "ALL" && t.userId !== txUserFilter) return false;
      if (!q) return true;
      return (
        t.description.toLowerCase().includes(q) ||
        (t.student?.name ?? "").toLowerCase().includes(q) ||
        (t.student?.email ?? "").toLowerCase().includes(q) ||
        t.source.toLowerCase().includes(q)
      );
    });
  }, [data, txSearch, txTypeFilter, txUserFilter]);

  const filteredBalances = useMemo(() => {
    if (!data) return [];
    const q = balSearch.trim().toLowerCase();
    if (!q) return data.userBalances;
    return data.userBalances.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.email.toLowerCase().includes(q) ||
        b.college.toLowerCase().includes(q)
    );
  }, [data, balSearch]);

  const handleExportTxnsCsv = () => {
    if (!filteredTxns.length) return;
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [
      ["Date", "Student", "Email", "Type", "Source", "Amount (INR)", "Description"].join(","),
      ...filteredTxns.map((t) =>
        [
          esc(formatDateTime(t.createdAt)),
          esc(t.student?.name ?? "Unknown"),
          esc(t.student?.email ?? ""),
          esc(t.type),
          esc(t.source),
          esc(t.amount),
          esc(t.description),
        ].join(",")
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wallet-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-14 text-sm font-semibold text-slate-600 shadow-sm">
        <Loader2 className="mb-2 h-6 w-6 animate-spin text-[#2B4EFF]" />
        Loading wallets &amp; transactions...
      </div>
    );
  }

  if (!data) return null;

  const getUtrConflicts = (utr?: string | null): UtrConflictEntry[] => {
    const key = utr?.trim().toUpperCase();
    if (!key || key.length < 4 || !data.utrConflicts) return [];
    return data.utrConflicts[key] ?? [];
  };

  return (
    <div className="space-y-6">
      {/* Header & Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0B1221]">
            Wallet Top-Ups, Redemptions &amp; All User Transactions
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Verify student Add-Balance UPI screenshots, approve redemptions with auto-deduction,
            and audit every transaction.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncingWinners || !data.tableReady}
            onClick={handleSyncWinners}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-extrabold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            {syncingWinners ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Sync Published Winners
          </button>
          <button
            type="button"
            disabled={!data.tableReady}
            onClick={() => {
              setAdjustUserId(data.students[0]?.id ?? "");
              setAdjustType("CREDIT");
              setAdjustAmount("");
              setAdjustDesc("");
              setAdjustOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" /> Credit / Adjust Wallet
          </button>
          <button
            type="button"
            onClick={() => loadData(false)}
            disabled={loading}
            className="rounded-xl border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {(!data.tableReady || data.topupsReady === false) && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Please run the latest wallet SQL migration in Supabase to enable{" "}
            <code className="font-mono">wallet_topup_requests</code> and{" "}
            <code className="font-mono">TOPUP / EXAM_FEE</code> transaction sources.
          </span>
        </div>
      )}

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {message}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
          <XCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        <div className="min-w-0 rounded-2xl border border-indigo-200 bg-white p-3.5 shadow-sm sm:p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#2B4EFF]">
            <QrCode className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Added (Top-Ups)</span>
          </p>
          <p
            title={formatINR(data.stats.totalTopupsCredited ?? 0)}
            className="mt-1.5 truncate text-base font-extrabold tabular-nums text-[#0B1221] sm:text-lg xl:text-xl"
          >
            {formatINR(data.stats.totalTopupsCredited ?? 0)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-emerald-200 bg-white p-3.5 shadow-sm sm:p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
            <IndianRupee className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Winnings Credited</span>
          </p>
          <p
            title={formatINR(data.stats.totalWinningsCredited)}
            className="mt-1.5 truncate text-base font-extrabold tabular-nums text-[#0B1221] sm:text-lg xl:text-xl"
          >
            {formatINR(data.stats.totalWinningsCredited)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-amber-200 bg-white p-3.5 shadow-sm sm:p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Pending Actions</span>
          </p>
          <p className="mt-1.5 truncate text-base font-extrabold tabular-nums text-amber-700 sm:text-lg xl:text-xl">
            {(data.stats.pendingTopupsCount ?? 0) + data.stats.pendingRequestsCount}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span className="truncate">Redeemed Out</span>
          </p>
          <p
            title={formatINR(data.stats.totalWithdrawnApproved)}
            className="mt-1.5 truncate text-base font-extrabold tabular-nums text-[#0B1221] sm:text-lg xl:text-xl"
          >
            {formatINR(data.stats.totalWithdrawnApproved)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4 col-span-2 sm:col-span-1">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
            <Wallet className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Net User Balances</span>
          </p>
          <p
            title={formatINR(data.stats.netOutstandingBalance)}
            className="mt-1.5 truncate text-base font-extrabold tabular-nums text-[#0B1221] sm:text-lg xl:text-xl"
          >
            {formatINR(data.stats.netOutstandingBalance)}
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setSubTab("topups")}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            subTab === "topups"
              ? "bg-[#0B1221] text-white"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <QrCode className="h-3.5 w-3.5" />
          Add Balance Requests
          {(data.stats.pendingTopupsCount ?? 0) > 0 && (
            <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-[#0B1221]">
              {data.stats.pendingTopupsCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab("withdrawals")}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            subTab === "withdrawals"
              ? "bg-[#0B1221] text-white"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          Redemption Requests
          {data.stats.pendingRequestsCount > 0 && (
            <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-[#0B1221]">
              {data.stats.pendingRequestsCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab("transactions")}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            subTab === "transactions"
              ? "bg-[#0B1221] text-white"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <ArrowDownLeft className="h-3.5 w-3.5" />
          All Transactions ({data.transactions.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("balances")}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            subTab === "balances"
              ? "bg-[#0B1221] text-white"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          User Balances ({data.userBalances.length})
        </button>
      </div>

      {/* SUB-TAB 1: ADD BALANCE (TOP-UP) REQUESTS */}
      {subTab === "topups" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              ["ALL", "PENDING_APPROVAL", "APPROVED", "REJECTED", "AWAITING_SCREENSHOT"] as const
            ).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setTpFilter(status)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                  tpFilter === status
                    ? "bg-[#2B4EFF] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {status.replace("_", " ")}
              </button>
            ))}
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={tpSearch}
                onChange={(e) => setTpSearch(e.target.value)}
                placeholder="Search request no, student, UTR..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#2B4EFF]"
              />
            </div>
          </div>

          {filteredTopups.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
              No Add-Balance requests match the selected filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTopups.map((tp) => {
                const badge = getTopupBadge(tp.status);
                return (
                  <div
                    key={tp.id}
                    className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#2B4EFF]">
                          {tp.requestNo}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(tp.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm font-extrabold text-[#0B1221]">
                        {tp.student?.name ?? "Unknown Student"}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          ({tp.student?.email})
                        </span>
                      </p>
                      <p className="text-xs text-slate-600">
                        {tp.utrNumber ? (
                          <>
                            UTR: <strong className="font-mono text-[#0B1221]">{tp.utrNumber}</strong>
                          </>
                        ) : (
                          "No UTR entered"
                        )}
                        {tp.student?.mobile && ` • ${tp.student.mobile}`}
                      </p>
                      {(() => {
                        const conflicts = getUtrConflicts(tp.utrNumber);
                        if (conflicts.length < 2) return null;
                        const hasExam = conflicts.some((c) => c.kind === "EXAM");
                        return (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                            <AlertTriangle className="h-3 w-3" />
                            {hasExam
                              ? `Duplicate UTR across Exams & Top-Ups! (×${conflicts.length})`
                              : `Duplicate Top-Up UTR! (×${conflicts.length})`}
                          </span>
                        );
                      })()}
                      {tp.rejectionReason && (
                        <p className="text-xs font-semibold text-rose-700">
                          Reason: {tp.rejectionReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <p className="text-2xl font-extrabold text-[#0B1221]">
                        {formatINR(tp.amount)}
                      </p>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {tp.screenshotFilename && (
                          <button
                            type="button"
                            onClick={() => {
                              setImgZoom(1);
                              setImgRotate(0);
                              setTopupProofModal(tp);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" /> View Proof
                          </button>
                        )}
                        {tp.status === "PENDING_APPROVAL" && (
                          <>
                            <button
                              type="button"
                              disabled={topupBusyId === tp.id}
                              onClick={() => {
                                setTopupRejectModal(tp);
                                setTopupRejectReason("");
                              }}
                              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={topupBusyId === tp.id}
                              onClick={() => handleModerateTopup(tp, "APPROVED")}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {topupBusyId === tp.id && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              Approve &amp; Credit
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: REDEMPTION REQUESTS */}
      {subTab === "withdrawals" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setWdFilter(status)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                  wdFilter === status
                    ? "bg-[#2B4EFF] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {status}
              </button>
            ))}
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={wdSearch}
                onChange={(e) => setWdSearch(e.target.value)}
                placeholder="Search request no, student, UPI, UTR..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#2B4EFF]"
              />
            </div>
          </div>

          {filteredWithdrawals.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
              No redemption requests match the selected filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredWithdrawals.map((w) => {
                const badge = getWithdrawalBadge(w.status);
                return (
                  <div
                    key={w.id}
                    className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#2B4EFF]">
                          {w.requestNo}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(w.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm font-extrabold text-[#0B1221]">
                        {w.student?.name ?? "Unknown Student"}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          ({w.student?.email})
                        </span>
                      </p>
                      <p className="text-xs text-slate-600">
                        Payout UPI:{" "}
                        <strong className="font-mono text-[#0B1221]">{w.upiId}</strong>
                        {w.accountHolderName && ` • Holder: ${w.accountHolderName}`}
                        {w.student?.mobile && ` • ${w.student.mobile}`}
                      </p>
                      {w.payoutUtr && (
                        <p className="text-xs font-bold text-emerald-700">
                          Payout UTR: <span className="font-mono">{w.payoutUtr}</span>
                        </p>
                      )}
                      {w.adminNote && (
                        <p className="text-xs text-slate-500">
                          <strong>Admin Note:</strong> {w.adminNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <p className="text-2xl font-extrabold text-[#0B1221]">
                        {formatINR(w.amount)}
                      </p>
                      {w.status === "PENDING" ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openReviewModal(w, "REJECTED")}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => openReviewModal(w, "APPROVED")}
                            className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            Approve &amp; Deduct
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-400">
                          Reviewed {w.reviewedAt ? formatDateTime(w.reviewedAt) : ""}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: ALL USER TRANSACTIONS */}
      {subTab === "transactions" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(["ALL", "CREDIT", "DEBIT"] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setTxTypeFilter(tp)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                  txTypeFilter === tp
                    ? "bg-[#2B4EFF] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {tp}
              </button>
            ))}
            <select
              value={txUserFilter}
              onChange={(e) => setTxUserFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1221]"
            >
              <option value="ALL">All Users</option>
              {data.userBalances.map((u) => (
                <option key={u.userId} value={u.userId}>
                  {u.name} ({u.txnCount} txns)
                </option>
              ))}
            </select>
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search student or description..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#2B4EFF]"
              />
            </div>
            <button
              type="button"
              disabled={filteredTxns.length === 0}
              onClick={handleExportTxnsCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0B1221] hover:bg-slate-50 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          </div>

          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {filteredTxns.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No transactions found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date &amp; Time</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTxns.map((t) => {
                      const isCredit = t.type === "CREDIT";
                      return (
                        <tr key={t.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-3 text-[11px] text-slate-500">
                            {formatDateTime(t.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#0B1221]">
                              {t.student?.name ?? "Student"}
                            </p>
                            <p className="text-[11px] text-slate-400">{t.student?.email}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isCredit
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {isCredit ? (
                                <ArrowDownLeft className="h-3 w-3" />
                              ) : (
                                <ArrowUpRight className="h-3 w-3" />
                              )}
                              {t.source}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{t.description}</td>
                          <td
                            className={`whitespace-nowrap px-4 py-3 text-right font-extrabold ${
                              isCredit ? "text-emerald-700" : "text-rose-700"
                            }`}
                          >
                            {isCredit ? "+" : "−"}
                            {formatINR(t.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: USER BALANCES */}
      {subTab === "balances" && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={balSearch}
              onChange={(e) => setBalSearch(e.target.value)}
              placeholder="Search student name, email, or college..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#2B4EFF]"
            />
          </div>

          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {filteredBalances.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No students with wallet activity yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3 text-right">Added</th>
                      <th className="px-4 py-3 text-right">Won</th>
                      <th className="px-4 py-3 text-right">Exam Fees</th>
                      <th className="px-4 py-3 text-right">Redeemed</th>
                      <th className="px-4 py-3 text-right">Available</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBalances.map((u) => (
                      <tr key={u.userId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#0B1221]">{u.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {u.email} • {u.college}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-[#2B4EFF]">
                          {formatINR(u.totalTopups ?? 0)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-700">
                          {formatINR(u.totalWon)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-700">
                          {formatINR(u.totalSpentOnExams ?? 0)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-700">
                          {formatINR(u.totalWithdrawn)}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-[#0B1221]">
                          {formatINR(u.availableBalance)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setTxUserFilter(u.userId);
                              setSubTab("transactions");
                            }}
                            className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-[#2B4EFF] hover:bg-indigo-100"
                          >
                            View Txns ({u.txnCount})
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TOP-UP SCREENSHOT LIGHTBOX */}
      {topupProofModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-[#0B1221]">
                  Top-Up Proof — {topupProofModal.requestNo}
                </h3>
                <p className="text-xs text-slate-500">
                  {topupProofModal.student?.name} • {formatINR(topupProofModal.amount)}
                  {topupProofModal.utrNumber && ` • UTR: ${topupProofModal.utrNumber}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTopupProofModal(null)}
                className="rounded-xl bg-slate-100 p-2"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(() => {
              const conflicts = getUtrConflicts(topupProofModal.utrNumber);
              if (conflicts.length < 2) return null;
              return (
                <div className="mb-3 space-y-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                    <span>
                      Fraud Alert: UTR <span className="font-mono">{topupProofModal.utrNumber}</span>{" "}
                      appears {conflicts.length} times! Verify carefully before crediting wallet.
                    </span>
                  </div>
                  <ul className="ml-6 list-disc space-y-0.5 text-[11px] font-semibold text-rose-700">
                    {conflicts.map((c) => (
                      <li key={`${c.kind}-${c.id}`}>
                        [{c.kind === "TOPUP" ? "Wallet Top-Up" : "Exam"}]{" "}
                        <span className="font-mono font-bold">{c.refNo}</span> — {c.studentName} (
                        {formatINR(c.amount)} • {c.status})
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}

            <div className="mb-3 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setImgZoom((z) => Math.max(0.5, z - 0.25))}
                className="rounded-lg border border-slate-300 bg-slate-50 p-1.5"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-[50px] text-center text-xs font-bold">
                {Math.round(imgZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setImgZoom((z) => Math.min(3, z + 0.25))}
                className="rounded-lg border border-slate-300 bg-slate-50 p-1.5"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setImgRotate((r) => (r + 90) % 360)}
                className="rounded-lg border border-slate-300 bg-slate-50 p-1.5"
              >
                <RotateCw className="h-4 w-4" />
              </button>
            </div>

            <div className="flex min-h-[260px] max-h-[55vh] items-center justify-center overflow-auto rounded-2xl border border-slate-200 bg-slate-100 p-4">
              {topupProofModal.screenshotFilename && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/uploads/${topupProofModal.screenshotFilename}`}
                  alt="Top-up payment screenshot"
                  style={{
                    transform: `scale(${imgZoom}) rotate(${imgRotate}deg)`,
                    transition: "transform 0.15s ease",
                  }}
                  className="max-h-[48vh] rounded-lg object-contain"
                />
              )}
            </div>

            {topupProofModal.status === "PENDING_APPROVAL" && (
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTopupRejectModal(topupProofModal);
                    setTopupProofModal(null);
                    setTopupRejectReason("");
                  }}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={topupBusyId === topupProofModal.id}
                  onClick={() => handleModerateTopup(topupProofModal, "APPROVED")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  {topupBusyId === topupProofModal.id && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Approve &amp; Credit {formatINR(topupProofModal.amount)}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* REJECT TOP-UP MODAL */}
      {topupRejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#0B1221]">
              Reject Top-Up — {topupRejectModal.requestNo}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {topupRejectModal.student?.name} • {formatINR(topupRejectModal.amount)}
            </p>
            <textarea
              rows={3}
              value={topupRejectReason}
              onChange={(e) => setTopupRejectReason(e.target.value)}
              placeholder="Explain why the screenshot was rejected (e.g., UTR missing or blurry image)..."
              className="mt-4 w-full rounded-xl border border-slate-300 p-3 text-xs outline-none focus:border-rose-500"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTopupRejectModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={topupBusyId === topupRejectModal.id}
                onClick={() =>
                  handleModerateTopup(
                    topupRejectModal,
                    "REJECTED",
                    topupRejectReason.trim() || undefined
                  )
                }
                className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REVIEW WITHDRAWAL MODAL */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmReview}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-[#0B1221]">
                  {reviewAction === "APPROVED"
                    ? "Approve & Auto-Deduct Payout"
                    : "Reject Redemption Request"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {reviewTarget.requestNo} • {reviewTarget.student?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-xl bg-slate-100 p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <p className="font-bold text-[#0B1221]">
                Amount: <span className="text-base">{formatINR(reviewTarget.amount)}</span>
              </p>
              <p className="mt-1 text-slate-600">
                UPI ID: <strong className="font-mono text-[#0B1221]">{reviewTarget.upiId}</strong>
              </p>
              {reviewTarget.accountHolderName && (
                <p className="mt-0.5 text-slate-600">
                  Account Name: <strong>{reviewTarget.accountHolderName}</strong>
                </p>
              )}
            </div>

            {reviewAction === "APPROVED" ? (
              <div className="mt-4 space-y-3">
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                  Once confirmed, <strong>{formatINR(reviewTarget.amount)}</strong> will be
                  automatically deducted from the student&apos;s wallet ledger.
                </p>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Payout UTR / Reference ID <span className="font-normal text-slate-400">(Recommended)</span>
                  </label>
                  <input
                    type="text"
                    value={payoutUtr}
                    onChange={(e) => setPayoutUtr(e.target.value)}
                    placeholder="e.g., 436298123456"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono outline-none focus:border-[#2B4EFF]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Note to Student <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="e.g., Paid via GPay"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                  Zero amount will be deducted. The requested amount remains available in the
                  student&apos;s wallet.
                </p>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Rejection Reason *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="e.g., Invalid UPI ID — please re-submit with a valid UPI handle."
                    className="w-full rounded-xl border border-slate-300 p-3 text-xs outline-none focus:border-rose-500"
                  />
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => setReviewTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewBusy}
                className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold text-white disabled:opacity-60 ${
                  reviewAction === "APPROVED"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {reviewBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {reviewAction === "APPROVED" ? "Confirm Approve & Deduct" : "Confirm Reject"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MANUAL CREDIT / ADJUST MODAL */}
      {adjustOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleManualAdjust}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-[#0B1221]">
                  Manual Wallet Credit / Debit
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Issue bonus winnings or manual balance correction with an audit note.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustOpen(false)}
                className="rounded-xl bg-slate-100 p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Student *</label>
                <select
                  required
                  value={adjustUserId}
                  onChange={(e) => setAdjustUserId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0B1221]"
                >
                  {data.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.email}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Type *</label>
                  <select
                    value={adjustType}
                    onChange={(e) => setAdjustType(e.target.value as "CREDIT" | "DEBIT")}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0B1221]"
                  >
                    <option value="CREDIT">CREDIT (+ Add)</option>
                    <option value="DEBIT">DEBIT (− Deduct)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(e.target.value)}
                    placeholder="e.g., 500"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold outline-none focus:border-[#2B4EFF]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Reason / Description *
                </label>
                <input
                  type="text"
                  required
                  value={adjustDesc}
                  onChange={(e) => setAdjustDesc(e.target.value)}
                  placeholder="e.g., Special merit bonus for SSC Mock"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={adjustBusy}
                onClick={() => setAdjustOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adjustBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-60"
              >
                {adjustBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Transaction
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
