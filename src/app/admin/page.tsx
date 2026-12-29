"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearAuthCache } from "@/components/Navbar";
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  CheckCircle2,
  CreditCard,
  Eye,
  FileQuestion,
  Inbox,
  LayoutDashboard,
  Loader2,
  LogOut,
  QrCode,
  Radio,
  RefreshCw,
  RotateCw,
  Search,
  ShieldCheck,
  Tag,
  Trophy,
  Users,
  Video,
  Wallet,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AdminExamsTab, type AdminExamRow } from "@/components/admin/AdminExamsTab";
import { AdminMessagesTab } from "@/components/admin/AdminMessagesTab";
import { AdminPromoCodesTab } from "@/components/admin/AdminPromoCodesTab";
import { AdminQuestionsTab } from "@/components/admin/AdminQuestionsTab";
import { AdminProctorTab } from "@/components/admin/AdminProctorTab";
import { AdminResultsTab } from "@/components/admin/AdminResultsTab";
import { AdminSampleRankingsTab } from "@/components/admin/AdminSampleRankingsTab";
import { AdminSettingsTab } from "@/components/admin/AdminSettingsTab";
import { AdminStudentsTab, type AdminStudentRow } from "@/components/admin/AdminStudentsTab";
import { AdminWalletTab } from "@/components/admin/AdminWalletTab";
import { AdminLiveClassesTab } from "@/components/admin/AdminLiveClassesTab";
import { formatDateTime, formatINR, getRegistrationStatusMeta } from "@/lib/format";
import type { Registration, SafeUser, SiteSettings, UtrConflictEntry } from "@/lib/types";

interface AdminRegRow extends Registration {
  student: SafeUser | null;
  examTitle: string;
  examCode: string;
  attemptStatus: string | null;
  tabSwitchCount: number;
  violationCount: number;
}

interface AdminOverviewData {
  settings: SiteSettings;
  upiPreview: { uri: string; qrDataUrl: string };
  stats: {
    totalStudents: number;
    activeStudents: number;
    disabledStudents: number;
    totalRegistrations: number;
    awaitingScreenshot: number;
    pendingApproval: number;
    approved: number;
    rejected: number;
    totalExams: number;
    liveExams: number;
    publishedExams: number;
    newMessagesCount?: number;
    pendingWithdrawalsCount?: number;
    pendingTopupsCount?: number;
    pendingWalletActionsCount?: number;
    revenueApproved: number;
  };
  exams: AdminExamRow[];
  registrations: AdminRegRow[];
  students: AdminStudentRow[];
  utrConflicts?: Record<string, UtrConflictEntry[]>;
}

type AdminTab =
  | "overview"
  | "students"
  | "payments"
  | "promo-codes"
  | "exams"
  | "questions"
  | "proctor"
  | "live-classes"
  | "results"
  | "sample-rankings"
  | "wallet"
  | "messages"
  | "settings";

export default function AdminPortalPage() {
  const router = useRouter();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [focusExamId, setFocusExamId] = useState<string | undefined>(undefined);

  // Payment filtering & moderation state
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [screenshotModal, setScreenshotModal] = useState<AdminRegRow | null>(null);
  const [imgZoom, setImgZoom] = useState(1);
  const [imgRotate, setImgRotate] = useState(0);
  const [rejectModal, setRejectModal] = useState<AdminRegRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [refundWalletOnReject, setRefundWalletOnReject] = useState(false);
  const [cleaningStorage, setCleaningStorage] = useState(false);
  const [storageMsg, setStorageMsg] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const openScreenshot = (reg: AdminRegRow) => {
    setImgZoom(1);
    setImgRotate(0);
    setScreenshotModal(reg);
  };

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        router.push("/login");
        return;
      }
      const json: AdminOverviewData = await res.json();
      setData(json);
    } catch {
      // ignore silent background sync errors
    } finally {
      if (!silent) setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Silent live auto-sync for new registrations, proofs, wallet top-ups, and messages
  useEffect(() => {
    const syncQuietly = () => {
      if (document.visibilityState !== "visible") return;
      if (screenshotModal || rejectModal) return;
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
  }, [loadData, rejectModal, screenshotModal]);

  const handleCleanupStorage = async () => {
    setCleaningStorage(true);
    setStorageMsg(null);
    try {
      const res = await fetch("/api/admin/storage/cleanup-screenshots", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setStorageMsg(json.error ?? "Cleanup failed.");
        return;
      }
      setStorageMsg(
        `Freed ${json.deletedFilesCount ?? 0} old screenshot file(s) from storage (cleared ${json.clearedRegistrations ?? 0} exam + ${json.clearedTopups ?? 0} top-up record(s)). UTR & audit history kept safely.`
      );
      await loadData();
    } catch {
      setStorageMsg("Network error while cleaning storage.");
    } finally {
      setCleaningStorage(false);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      clearAuthCache();
      router.replace("/");
      router.refresh();
    } catch {
      setLoggingOut(false);
    }
  };

  const moderateRegistration = async (
    regId: string,
    status: "APPROVED" | "REJECTED",
    reason?: string,
    refundWallet = false
  ) => {
    const previous = data;
    // Optimistic UI update so Approve/Reject feels instant
    setData((prev) => {
      if (!prev) return prev;
      const target = prev.registrations.find((r) => r.id === regId);
      if (!target) return prev;
      const oldStatus = target.status;
      const nextRegs = prev.registrations.map((r) =>
        r.id === regId
          ? {
              ...r,
              status,
              rejectionReason: status === "REJECTED" ? reason : undefined,
            }
          : r
      );
      const stats = { ...prev.stats };
      if (oldStatus === "PENDING_APPROVAL") stats.pendingApproval = Math.max(0, stats.pendingApproval - 1);
      if (oldStatus === "APPROVED") stats.approved = Math.max(0, stats.approved - 1);
      if (oldStatus === "REJECTED") stats.rejected = Math.max(0, stats.rejected - 1);
      if (status === "APPROVED") stats.approved += 1;
      if (status === "REJECTED") stats.rejected += 1;
      return { ...prev, registrations: nextRegs, stats };
    });

    setRejectModal(null);
    setRejectReason("");
    setRefundWalletOnReject(false);
    setScreenshotModal(null);
    setActionBusy(regId);
    try {
      const res = await fetch(`/api/admin/registrations/${regId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          rejectionReason: reason,
          ...(status === "REJECTED" && refundWallet ? { refundWallet: true } : {}),
        }),
      });
      if (!res.ok) {
        if (previous) setData(previous); // roll back on error
        return;
      }
      await loadData();
    } catch {
      if (previous) setData(previous);
    } finally {
      setActionBusy(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] text-sm font-semibold text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#2B4EFF]" />
        Loading Admin Control Portal...
      </div>
    );
  }

  if (!data) return null;

  const filteredRegs = data.registrations.filter((reg) => {
    if (statusFilter !== "ALL" && reg.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        reg.regNo.toLowerCase().includes(q) ||
        reg.student?.name?.toLowerCase().includes(q) ||
        reg.student?.email?.toLowerCase().includes(q) ||
        reg.student?.mobile?.includes(q) ||
        reg.student?.college?.toLowerCase().includes(q) ||
        reg.examTitle.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pendingQueue = data.registrations.filter((r) => r.status === "PENDING_APPROVAL");

  // Detect duplicate UTR numbers across registrations to prevent reused screenshot fraud
  const duplicateUtrCounts = new Map<string, number>();
  for (const r of data.registrations) {
    const key = r.utrNumber?.trim().toUpperCase();
    if (key && key.length >= 4) {
      duplicateUtrCounts.set(key, (duplicateUtrCounts.get(key) ?? 0) + 1);
    }
  }
  const getCrossTableConflicts = (utr?: string): UtrConflictEntry[] => {
    const key = utr?.trim().toUpperCase();
    if (!key || key.length < 4 || key.startsWith("WALLET-") || key.startsWith("FREE-")) return [];
    const fromServer = data.utrConflicts?.[key];
    if (fromServer && fromServer.length > 1) return fromServer;
    return [];
  };
  const getDuplicateUtrCount = (utr?: string) => {
    const cross = getCrossTableConflicts(utr);
    if (cross.length > 1) return cross.length;
    const key = utr?.trim().toUpperCase();
    if (!key || key.length < 4 || key.startsWith("WALLET-") || key.startsWith("FREE-")) return 0;
    const count = duplicateUtrCounts.get(key) ?? 0;
    return count > 1 ? count : 0;
  };

  const QUICK_REJECT_REASONS = [
    "Blurry or unreadable screenshot. Please upload a clear full image.",
    "UTR / Transaction ID is missing or cropped. Please re-upload showing the full receipt.",
    "Amount paid does not match the exact exam fee. Please check and upload valid proof.",
    "Payment status shows pending or failed. Please upload after payment succeeds.",
    "Duplicate screenshot or UTR already used on another registration.",
  ];

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    {
      id: "students",
      label: "Students",
      icon: Users,
      badge: data.stats.totalStudents || undefined,
    },
    {
      id: "payments",
      label: "Payments & Verifications",
      icon: CreditCard,
      badge: data.stats.pendingApproval || undefined,
    },
    { id: "promo-codes", label: "Promo Codes", icon: Tag },
    { id: "exams", label: "Exams Manager", icon: BookOpenCheck },
    { id: "questions", label: "Questions Bank", icon: FileQuestion },
    { id: "proctor", label: "Live Proctor", icon: Radio },
    { id: "live-classes", label: "Live Classes & Teachers", icon: Video },
    { id: "results", label: "Results & Publish", icon: Award },
    { id: "sample-rankings", label: "Sample Rankings", icon: Trophy },
    {
      id: "wallet",
      label: "Wallet & Payouts",
      icon: Wallet,
      badge: data.stats.pendingWalletActionsCount || data.stats.pendingWithdrawalsCount || undefined,
    },
    {
      id: "messages",
      label: "Messages",
      icon: Inbox,
      badge: data.stats.newMessagesCount || undefined,
    },
    { id: "settings", label: "UPI QR & Settings", icon: QrCode },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8FC] flex flex-col">
      {/* Top Dark Admin Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1221] text-white">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-yellow-600 text-[#0B1221]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold leading-tight sm:text-sm">
                {data.settings.siteName} — Admin Portal
              </p>
              <p className="truncate text-[10px] font-semibold text-amber-400 sm:text-[11px]">
                Full Control Center • QR Payee: {data.settings.upiPayeeName}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              href="/"
              target="_blank"
              className="hidden rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 sm:inline-block"
            >
              View Live Site ↗
            </Link>
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live Auto-Sync
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => loadData(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Refreshing..." : "Refresh"}
            </button>
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-60"
            >
              {loggingOut ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              {loggingOut ? "Signing Out..." : "Sign Out"}
            </button>
          </div>
        </div>

        {/* Navigation Tab Bar */}
        <div className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-white text-[#0B1221] shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <item.icon className="h-3.5 w-3.5" />
                {item.label}
                {item.badge && (
                  <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-[#0B1221]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
        {/* TAB: OVERVIEW */}
        {tab === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8">
              <KpiCard label="Total Registered" value={data.stats.totalStudents} />
              <KpiCard
                label="Active Students"
                value={data.stats.activeStudents}
                tone="emerald"
              />
              <KpiCard
                label="Disabled"
                value={data.stats.disabledStudents}
                tone={data.stats.disabledStudents > 0 ? "rose" : undefined}
              />
              <KpiCard
                label="Pending Proof"
                value={data.stats.pendingApproval}
                tone="amber"
              />
              <KpiCard label="Approved" value={data.stats.approved} tone="emerald" />
              <KpiCard label="Rejected" value={data.stats.rejected} tone="rose" />
              <KpiCard
                label="Live Exams"
                value={`${data.stats.liveExams}/${data.stats.totalExams}`}
                tone="indigo"
              />
              <KpiCard
                label="Verified Fees"
                value={formatINR(data.stats.revenueApproved)}
                tone="emerald"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Pending Approval Queue */}
              <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-[#0B1221]">
                    Pending Payment Verifications ({pendingQueue.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("PENDING_APPROVAL");
                      setTab("payments");
                    }}
                    className="text-xs font-bold text-[#2B4EFF] hover:underline"
                  >
                    Open Full Queue →
                  </button>
                </div>

                {pendingQueue.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    All caught up! No pending payment screenshots right now.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {pendingQueue.map((reg) => (
                      <div
                        key={reg.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-extrabold text-[#2B4EFF]">
                              {reg.regNo}
                            </span>
                            <span className="text-xs font-bold text-[#0B1221]">
                              {reg.student?.name}
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700">
                              {formatINR(reg.feeAmount)}
                            </span>
                            {getDuplicateUtrCount(reg.utrNumber) > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                                <AlertTriangle className="h-3 w-3" />
                                Duplicate UTR (×{getDuplicateUtrCount(reg.utrNumber)})
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {reg.examTitle} • {reg.student?.college}
                            {reg.utrNumber && ` • UTR: ${reg.utrNumber}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openScreenshot(reg)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" /> View Receipt
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy === reg.id}
                            onClick={() => moderateRegistration(reg.id, "APPROVED")}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectModal(reg);
                              setRejectReason("");
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active UPI QR Snapshot */}
              <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-center">
                <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-amber-700">
                  <Trophy className="h-4 w-4" /> Topper Prize:{" "}
                  {formatINR(data.settings.topperPrizeAmount)}
                </div>
                <p className="mt-3 text-sm font-extrabold text-[#0B1221]">
                  {data.settings.upiPayeeName}
                </p>
                <p className="text-[11px] font-medium text-slate-500">
                  Raw UPI ID hidden from students
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={data.upiPreview.qrDataUrl}
                  alt="Admin UPI QR"
                  className="mx-auto my-3 h-40 w-40 rounded-xl border border-slate-200 p-1.5"
                />
                <button
                  type="button"
                  onClick={() => setTab("settings")}
                  className="w-full rounded-xl bg-slate-100 py-2 text-xs font-bold text-[#0B1221] hover:bg-slate-200"
                >
                  Change QR Name / UPI ID
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB: STUDENTS MANAGEMENT & FULL REPORT */}
        {tab === "students" && (
          <AdminStudentsTab students={data.students} onRefresh={loadData} />
        )}

        {/* TAB: PAYMENTS & STUDENTS */}
        {tab === "payments" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="relative min-w-[240px] flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Reg No, student, email, college..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none focus:border-[#2B4EFF]"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  ["ALL", "All"],
                  ["PENDING_APPROVAL", "Pending"],
                  ["APPROVED", "Approved"],
                  ["REJECTED", "Rejected"],
                  ["AWAITING_SCREENSHOT", "No Screenshot"],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStatusFilter(val)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      statusFilter === val
                        ? "bg-[#2B4EFF] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={cleaningStorage}
                  onClick={handleCleanupStorage}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
                  title="Delete old screenshots from already approved/rejected payments to free Supabase storage"
                >
                  {cleaningStorage && <Loader2 className="h-3 w-3 animate-spin" />}
                  {cleaningStorage ? "Cleaning..." : "Free Storage"}
                </button>
              </div>
            </div>

            {storageMsg && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
                {storageMsg}
              </div>
            )}

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Reg. No.</th>
                      <th className="px-4 py-3">Student & College</th>
                      <th className="px-4 py-3">Exam & Fee</th>
                      <th className="px-4 py-3">UTR / Receipt</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRegs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                          No matching registrations found.
                        </td>
                      </tr>
                    ) : (
                      filteredRegs.map((reg) => {
                        const meta = getRegistrationStatusMeta(reg.status);
                        return (
                          <tr key={reg.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 align-top">
                              <p className="font-mono font-extrabold text-[#2B4EFF]">{reg.regNo}</p>
                              <p className="text-[10px] text-slate-400">
                                {formatDateTime(reg.createdAt)}
                              </p>
                            </td>
                            <td className="px-4 py-3 align-top">
                              <p className="font-bold text-[#0B1221]">{reg.student?.name}</p>
                              <p className="text-[11px] text-slate-500">
                                {reg.student?.email} • {reg.student?.mobile}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {reg.student?.college} ({reg.student?.course},{" "}
                                {reg.student?.branch} • {reg.student?.yearSemester})
                              </p>
                            </td>
                            <td className="px-4 py-3 align-top">
                              <p className="font-bold text-[#0B1221]">{reg.examCode}</p>
                              <p className="text-[11px] text-slate-600">{reg.examTitle}</p>
                              {(reg.walletAmountUsed ?? 0) > 0 ? (
                                <div className="mt-1 space-y-0.5">
                                  <p className="font-bold text-slate-800">
                                    Total:{" "}
                                    {formatINR(reg.feeAmount + (reg.walletAmountUsed ?? 0))}
                                  </p>
                                  <p className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800 border border-emerald-200">
                                    <Wallet className="h-2.5 w-2.5" />
                                    {reg.feeAmount > 0
                                      ? `SPLIT: ${formatINR(reg.walletAmountUsed ?? 0)} Wallet + ${formatINR(reg.feeAmount)} UPI`
                                      : `PAID FULL VIA WALLET (${formatINR(reg.walletAmountUsed ?? 0)})`}
                                  </p>
                                </div>
                              ) : (
                                <p className="mt-0.5 font-bold text-slate-800">
                                  {formatINR(reg.feeAmount)}
                                  {reg.utrNumber?.startsWith("WALLET-") && (
                                    <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-700 border border-emerald-200">
                                      <Wallet className="h-2.5 w-2.5" /> WALLET
                                    </span>
                                  )}
                                </p>
                              )}
                              {reg.promoCode && (
                                <p className="mt-0.5 inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                                  <Tag className="h-2.5 w-2.5" />
                                  {reg.promoCode}
                                  {reg.discountAmount ? ` (−${formatINR(reg.discountAmount)})` : ""}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top">
                              {reg.utrNumber ? (
                                <div className="space-y-1">
                                  <p className="font-mono text-[11px] font-bold text-slate-700">
                                    UTR: {reg.utrNumber}
                                  </p>
                                  {getDuplicateUtrCount(reg.utrNumber) > 0 && (() => {
                                    const cross = getCrossTableConflicts(reg.utrNumber);
                                    const hasTopup = cross.some((c) => c.kind === "TOPUP");
                                    return (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                                        <AlertTriangle className="h-2.5 w-2.5" />
                                        {hasTopup
                                          ? `Reused in Wallet Top-Up! (×${cross.length})`
                                          : `Duplicate UTR (×${getDuplicateUtrCount(reg.utrNumber)})`}
                                      </span>
                                    );
                                  })()}
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-400">No UTR</p>
                              )}
                              {reg.screenshotFilename ? (
                                <button
                                  type="button"
                                  onClick={() => openScreenshot(reg)}
                                  className="mt-1 inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-[11px] font-bold text-[#2B4EFF] hover:bg-indigo-100"
                                >
                                  <Eye className="h-3 w-3" /> View Screenshot
                                </button>
                              ) : reg.status === "APPROVED" || reg.status === "REJECTED" ? (
                                <span className="mt-1 inline-block text-[11px] font-medium text-slate-400">
                                  Cleared (space freed)
                                </span>
                              ) : (
                                <span className="mt-1 inline-block text-[11px] text-rose-500">
                                  Not uploaded
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top">
                              <span
                                className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${meta.bg} ${meta.text} ${meta.border}`}
                              >
                                {meta.label}
                              </span>
                              {reg.rejectionReason && (
                                <p className="mt-1 max-w-[180px] text-[10px] text-rose-600">
                                  {reg.rejectionReason}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top text-right">
                              <div className="flex justify-end gap-1.5">
                                {reg.status !== "APPROVED" && (
                                  <button
                                    type="button"
                                    disabled={actionBusy === reg.id}
                                    onClick={() => moderateRegistration(reg.id, "APPROVED")}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                                  >
                                    {actionBusy === reg.id && (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    )}
                                    {actionBusy === reg.id ? "Approving..." : "Approve"}
                                  </button>
                                )}
                                {reg.status !== "REJECTED" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectModal(reg);
                                      setRejectReason("");
                                    }}
                                    className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                                  >
                                    Reject
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB: PROMO CODES */}
        {tab === "promo-codes" && <AdminPromoCodesTab exams={data.exams} />}

        {/* TAB: EXAMS */}
        {tab === "exams" && (
          <AdminExamsTab
            exams={data.exams}
            onChanged={loadData}
            onOpenQuestions={(examId) => {
              setFocusExamId(examId);
              setTab("questions");
            }}
            onOpenResults={(examId) => {
              setFocusExamId(examId);
              setTab("results");
            }}
          />
        )}

        {/* TAB: QUESTIONS */}
        {tab === "questions" && (
          <AdminQuestionsTab
            exams={data.exams}
            initialExamId={focusExamId}
            onChanged={loadData}
          />
        )}

        {/* TAB: LIVE PROCTOR */}
        {tab === "proctor" && <AdminProctorTab exams={data.exams} />}

        {/* TAB: LIVE CLASSES & TEACHERS */}
        {tab === "live-classes" && <AdminLiveClassesTab />}

        {/* TAB: RESULTS & PUBLISH */}
        {tab === "results" && (
          <AdminResultsTab
            exams={data.exams}
            initialExamId={focusExamId}
            onChanged={loadData}
          />
        )}

        {/* TAB: SAMPLE RANKINGS (ADMIN-CONTROLLED DEMO LEADERBOARDS) */}
        {tab === "sample-rankings" && <AdminSampleRankingsTab exams={data.exams} />}

        {/* TAB: WALLET & PAYOUTS */}
        {tab === "wallet" && <AdminWalletTab onChanged={loadData} />}

        {/* TAB: MESSAGES */}
        {tab === "messages" && <AdminMessagesTab onCountsChanged={loadData} />}

        {/* TAB: UPI QR & SETTINGS */}
        {tab === "settings" && (
          <AdminSettingsTab
            settings={data.settings}
            exams={data.exams}
            upiPreview={data.upiPreview}
            onSaved={loadData}
          />
        )}
      </main>

      {/* SCREENSHOT PREVIEW LIGHTBOX */}
      {screenshotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#0B1221]">
                  Payment Screenshot — {screenshotModal.regNo}
                </h3>
                <p className="text-xs text-slate-500">
                  {screenshotModal.student?.name} • {screenshotModal.examTitle} •{" "}
                  {formatINR(screenshotModal.feeAmount)}
                  {screenshotModal.utrNumber && ` • UTR: ${screenshotModal.utrNumber}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScreenshotModal(null)}
                className="rounded-xl bg-slate-100 p-2"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Full Payment Breakdown for Admin Verification */}
            {(() => {
              const walletUsed = screenshotModal.walletAmountUsed ?? 0;
              const upiToVerify = screenshotModal.feeAmount;
              const discount = screenshotModal.discountAmount ?? 0;
              const baseFee =
                screenshotModal.originalFee && screenshotModal.originalFee > 0
                  ? screenshotModal.originalFee
                  : upiToVerify + walletUsed + discount;
              return (
                <div className="mb-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs">
                  <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-[#2B4EFF]">
                    Full Payment Breakdown — Check Carefully Before Approving
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Exam Fee</span>
                      <span className="font-mono font-bold text-[#0B1221]">
                        {formatINR(baseFee)}
                      </span>
                    </div>
                    {discount > 0 && (
                      <div className="flex items-center justify-between text-emerald-700 font-bold">
                        <span>
                          Promo Discount {screenshotModal.promoCode ? `(${screenshotModal.promoCode})` : ""}
                        </span>
                        <span className="font-mono">−{formatINR(discount)}</span>
                      </div>
                    )}
                    {walletUsed > 0 && (
                      <div className="flex items-center justify-between text-emerald-800 font-bold">
                        <span className="inline-flex items-center gap-1">
                          <Wallet className="h-3.5 w-3.5" /> Paid from Wallet (Already Deducted ✓)
                        </span>
                        <span className="font-mono">−{formatINR(walletUsed)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between border-t border-indigo-200 pt-2">
                      <span className="font-extrabold text-[#0B1221]">
                        Verify on Screenshot (UPI Paid)
                      </span>
                      <span className="rounded-lg bg-amber-100 px-2.5 py-0.5 font-mono text-base font-extrabold text-amber-900">
                        {formatINR(upiToVerify)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {getDuplicateUtrCount(screenshotModal.utrNumber) > 0 && (() => {
              const conflicts = getCrossTableConflicts(screenshotModal.utrNumber);
              return (
                <div className="mb-3 space-y-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                    <span>
                      Warning: UTR <span className="font-mono">{screenshotModal.utrNumber}</span>{" "}
                      appears {getDuplicateUtrCount(screenshotModal.utrNumber)} times across{" "}
                      {conflicts.some((c) => c.kind === "TOPUP")
                        ? "Exams AND Wallet Top-Ups!"
                        : "multiple registrations!"}
                    </span>
                  </div>
                  {conflicts.length > 0 && (
                    <ul className="ml-6 list-disc space-y-0.5 text-[11px] font-semibold text-rose-700">
                      {conflicts.map((c) => (
                        <li key={`${c.kind}-${c.id}`}>
                          [{c.kind === "TOPUP" ? "Wallet Top-Up" : "Exam"}]{" "}
                          <span className="font-mono font-bold">{c.refNo}</span> — {c.studentName} (
                          {formatINR(c.amount)} • {c.status})
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })()}

            {screenshotModal.screenshotFilename ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setImgZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <ZoomOut className="h-3.5 w-3.5" /> Zoom Out
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImgZoom(1);
                      setImgRotate(0);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {Math.round(imgZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <ZoomIn className="h-3.5 w-3.5" /> Zoom In
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgRotate((r) => (r + 90) % 360)}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100"
                  >
                    <RotateCw className="h-3.5 w-3.5" /> Rotate 90°
                  </button>
                </div>

                <div className="flex max-h-[58vh] items-center justify-center overflow-auto rounded-2xl border border-slate-200 bg-slate-100 p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/uploads/${encodeURIComponent(screenshotModal.screenshotFilename)}`}
                    alt="Payment receipt"
                    style={{
                      transform: `scale(${imgZoom}) rotate(${imgRotate}deg)`,
                      transformOrigin: "center center",
                    }}
                    className="max-h-[52vh] rounded-xl object-contain transition-transform duration-200"
                  />
                </div>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-slate-500">No screenshot uploaded.</p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = screenshotModal;
                  setScreenshotModal(null);
                  setRejectModal(target);
                  setRejectReason("");
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                Reject & Request Re-upload
              </button>
              <button
                type="button"
                disabled={actionBusy === screenshotModal.id}
                onClick={() => moderateRegistration(screenshotModal.id, "APPROVED")}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Approve Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT WITH REASON MODAL */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#0B1221]">Reject Payment Proof</h3>
            <p className="mt-1 text-xs text-slate-500">
              {rejectModal.regNo} ({rejectModal.student?.name}). The student will see your note and
              immediately get a <strong>Re-upload Screenshot</strong> button.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_REJECT_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRejectReason(preset)}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-left text-[11px] font-semibold text-rose-800 transition hover:bg-rose-100"
                >
                  {preset.split(".")[0]}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Or type a custom note for the student..."
              className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-xs outline-none focus:border-rose-500"
            />
            {(rejectModal.walletAmountUsed ?? 0) > 0 && (
              <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                <input
                  type="checkbox"
                  checked={refundWalletOnReject}
                  onChange={(e) => setRefundWalletOnReject(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-amber-600"
                />
                <span>
                  Also refund <strong>{formatINR(rejectModal.walletAmountUsed ?? 0)}</strong> back
                  to student&apos;s wallet (resets fee to{" "}
                  <strong>
                    {formatINR(rejectModal.feeAmount + (rejectModal.walletAmountUsed ?? 0))}
                  </strong>
                  ). Leave unchecked if the screenshot is just blurry so they only re-upload{" "}
                  <strong>{formatINR(rejectModal.feeAmount)}</strong>.
                </span>
              </label>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectModal(null);
                  setRefundWalletOnReject(false);
                }}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy === rejectModal.id}
                onClick={() =>
                  moderateRegistration(
                    rejectModal.id,
                    "REJECTED",
                    rejectReason.trim(),
                    refundWalletOnReject
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {actionBusy === rejectModal.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {actionBusy === rejectModal.id ? "Rejecting..." : "Confirm Reject"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone?: "amber" | "emerald" | "rose" | "indigo";
}) {
  const color =
    tone === "amber"
      ? "text-amber-600"
      : tone === "emerald"
        ? "text-emerald-600"
        : tone === "rose"
          ? "text-rose-600"
          : tone === "indigo"
            ? "text-[#2B4EFF]"
            : "text-[#0B1221]";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold tracking-tight ${color}`}>{value}</p>
    </div>
  );
}
