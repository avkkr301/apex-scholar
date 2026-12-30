"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Play,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Tag,
  Target,
  Trophy,
  Upload,
  UserCircle2,
  Video,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { Navbar, clearAuthCache } from "@/components/Navbar";
import { UpiPaymentPanel, type PaymentQrData } from "@/components/UpiPaymentPanel";
import { ResultReviewCard } from "@/components/ResultReviewCard";
import { ProfileTab, getProfileCompletion } from "@/components/student/ProfileTab";
import { ProfileGateModal } from "@/components/student/ProfileGateModal";
import { CountdownTimer } from "@/components/student/CountdownTimer";
import { NotificationBell } from "@/components/student/NotificationBell";
import { ProgressChart } from "@/components/student/ProgressChart";
import { RetryWrongQuiz } from "@/components/student/RetryWrongQuiz";
import { WalletTab } from "@/components/student/WalletTab";
import { DailyQuizReportCard } from "@/components/student/DailyQuizReportCard";
import { LiveClassesTab } from "@/components/student/LiveClassesTab";
import { ConsistencyHeatmap } from "@/components/student/ConsistencyHeatmap";
import { trackEvent } from "@/lib/analytics";
import { getMissingProfileFields } from "@/lib/profile";
import {
  formatCompactINR,
  formatDateTime,
  formatINR,
  getExamStatusMeta,
  getRegistrationStatusMeta,
} from "@/lib/format";
import type {
  AttemptStatus,
  Exam,
  ExamResult,
  PrizeTier,
  RegistrationStatus,
  SafeUser,
} from "@/lib/types";

interface DashboardReg {
  id: string;
  regNo: string;
  examId: string;
  feeAmount: number;
  originalFee?: number;
  discountAmount?: number;
  promoCode?: string;
  walletAmountUsed?: number;
  status: RegistrationStatus;
  paymentConfirmed: boolean;
  utrNumber?: string;
  screenshotFilename?: string;
  rejectionReason?: string;
  createdAt: string;
  exam: (Exam & { questionCount: number; totalMarks: number }) | null;
  attempt: {
    id: string;
    status: AttemptStatus;
    startedAt: string;
    expiresAt: string;
    submittedAt?: string;
    tabSwitchCount: number;
    violationCount: number;
  } | null;
  resultAvailable: boolean;
  payment: PaymentQrData | null;
}

interface DashboardResult extends ExamResult {
  examTitle: string;
  examCode: string;
  examDate: string;
  prizeAmount: number;
  prizeTiers?: PrizeTier[];
  topperName: string | null;
  topperScore: number | null;
}

interface DashboardData {
  user: SafeUser;
  settings: {
    siteName: string;
    upiPayeeName: string;
    topperPrizeAmount: number;
    contactEmail: string;
  };
  registrations: DashboardReg[];
  approvedExams: DashboardReg[];
  results: DashboardResult[];
  availableExams: (Exam & { questionCount: number; totalMarks: number })[];
  walletAvailableBalance?: number;
  walletTableReady?: boolean;
}

type TabId = "overview" | "exams" | "applied" | "live-classes" | "stats" | "history" | "wallet" | "profile";

type ExamCatalogFilter = "ALL" | "OPEN" | "LIVE" | "UPCOMING" | "APPLIED" | "COMPLETED";
type AppliedFilter = "ALL" | "APPROVED" | "ACTION_NEEDED" | "PENDING_APPROVAL" | "REJECTED";

function getAttemptStatusMeta(status: AttemptStatus): { label: string; cls: string } {
  switch (status) {
    case "SUBMITTED":
      return { label: "Submitted", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    case "AUTO_SUBMITTED_TIME":
      return {
        label: "Auto-Submitted (Time Up)",
        cls: "bg-amber-50 text-amber-700 border-amber-200",
      };
    case "AUTO_SUBMITTED_CHEAT":
      return {
        label: "Terminated (Proctoring)",
        cls: "bg-rose-50 text-rose-700 border-rose-200",
      };
    case "IN_PROGRESS":
    default:
      return { label: "In Progress", cls: "bg-indigo-50 text-[#2B4EFF] border-indigo-200" };
  }
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function StudentDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("tab") as TabId | null;
  const applyExamIdParam = searchParams.get("apply") ?? "";

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>(
    initialTabParam &&
      ["overview", "exams", "applied", "live-classes", "stats", "history", "wallet", "profile"].includes(initialTabParam)
      ? initialTabParam
      : "overview"
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [examSearch, setExamSearch] = useState("");
  const [examFilter, setExamFilter] = useState<ExamCatalogFilter>("ALL");
  const [appliedFilter, setAppliedFilter] = useState<AppliedFilter>("ALL");
  const [scorecardExamId, setScorecardExamId] = useState<string>("ALL");

  const [uploadTarget, setUploadTarget] = useState<DashboardReg | null>(null);
  const [profileGateOpen, setProfileGateOpen] = useState(false);
  const [pendingApplyExamId, setPendingApplyExamId] = useState<string | null>(null);
  const [enrollTargetExam, setEnrollTargetExam] = useState<
    (Exam & { questionCount: number; totalMarks: number }) | null
  >(null);
  const [enrollPromoInput, setEnrollPromoInput] = useState("");
  const [enrollPromoChecking, setEnrollPromoChecking] = useState(false);
  const [enrollPromoError, setEnrollPromoError] = useState<string | null>(null);
  const [enrollPromoApplied, setEnrollPromoApplied] = useState<{
    code: string;
    discountPercent: number;
    originalFee: number;
    discountAmount: number;
    finalFee: number;
    isFree: boolean;
  } | null>(null);
  const [enrollSubmitError, setEnrollSubmitError] = useState<string | null>(null);
  const [enrollSuccessInfo, setEnrollSuccessInfo] = useState<{
    regNo: string;
    examTitle: string;
    autoApproved: boolean;
  } | null>(null);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [payingWalletRegId, setPayingWalletRegId] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const autoAppliedRef = useRef(false);
  const autoPromptedProfileRef = useRef(false);
  const dataRef = useRef<DashboardData | null>(null);
  const syncInFlightRef = useRef(false);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const emitRefreshNotifications = useCallback(() => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("apex:refresh-notifications"));
    }
  }, []);

  const fetchDashboardData = useCallback(async (): Promise<DashboardData | null> => {
    const res = await fetch("/api/student/dashboard", { cache: "no-store" });
    if (res.status === 401) {
      router.push("/login");
      return null;
    }
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json?.error ?? "Failed to load dashboard data.");
    }
    if (json.redirectTo === "/admin" || json.user?.role === "admin") {
      clearAuthCache();
      router.replace("/admin");
      return null;
    }
    if (json.redirectTo === "/teacher" || json.user?.role === "teacher") {
      clearAuthCache();
      router.replace("/teacher");
      return null;
    }
    return json as DashboardData;
  }, [router]);

  const applyFreshDashboard = useCallback(
    (fresh: DashboardData, showChangeToasts = false) => {
      const prev = dataRef.current;
      if (showChangeToasts && prev) {
        // Notify student automatically when Admin approves a seat, starts an exam, or credits wallet
        const prevRegMap = new Map(prev.registrations.map((r) => [r.id, r]));
        const newlyApproved = fresh.registrations.find(
          (r) =>
            r.status === "APPROVED" &&
            prevRegMap.get(r.id) &&
            prevRegMap.get(r.id)!.status !== "APPROVED"
        );
        const newlyLive = fresh.approvedExams.find((r) => {
          const old = prevRegMap.get(r.id);
          return r.exam?.status === "LIVE" && old?.exam?.status !== "LIVE";
        });
        const prevBal = prev.walletAvailableBalance ?? 0;
        const nextBal = fresh.walletAvailableBalance ?? 0;

        if (newlyLive?.exam) {
          setToast({
            type: "success",
            text: `${newlyLive.exam.title} is now LIVE! You can launch it right now.`,
          });
          emitRefreshNotifications();
        } else if (newlyApproved) {
          setToast({
            type: "success",
            text: `Payment approved! Your seat for ${newlyApproved.exam?.title ?? newlyApproved.regNo} is now confirmed.`,
          });
          emitRefreshNotifications();
        } else if (nextBal > prevBal) {
          setToast({
            type: "success",
            text: `Wallet credited! New available balance: ${formatINR(nextBal)}`,
          });
          emitRefreshNotifications();
        }
      }
      setData(fresh);
    },
    [emitRefreshNotifications]
  );

  const loadDashboard = useCallback(
    async (silent = false, showSpinner = true) => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      if (silent && showSpinner) setRefreshing(true);
      else if (!silent) setLoading(true);
      try {
        const json = await fetchDashboardData();
        if (json) applyFreshDashboard(json, silent && !showSpinner);
      } catch {
        if (!silent || showSpinner) {
          setToast({ type: "error", text: "Could not refresh dashboard. Please try again." });
        }
      } finally {
        syncInFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applyFreshDashboard, fetchDashboardData]
  );

  useEffect(() => {
    let active = true;
    fetchDashboardData()
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch(() => {
        if (active) setToast({ type: "error", text: "Failed to load dashboard data." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchDashboardData]);

  // Live silent background auto-sync (no manual refresh needed)
  useEffect(() => {
    const syncQuietly = () => {
      if (document.visibilityState !== "visible") return;
      if (uploadTarget || enrollTargetExam || profileGateOpen) return;
      loadDashboard(true, false);
    };
    const interval = window.setInterval(syncQuietly, 20_000);
    window.addEventListener("focus", syncQuietly);
    document.addEventListener("visibilitychange", syncQuietly);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", syncQuietly);
      document.removeEventListener("visibilitychange", syncQuietly);
    };
  }, [enrollTargetExam, loadDashboard, profileGateOpen, uploadTarget]);

  const submitEnrollWithPromo = useCallback(
    async (
      examId: string,
      promoCode?: string,
      payWithWallet = false,
      usePartialWallet = false
    ) => {
      setEnrollingId(examId);
      setEnrollSubmitError(null);
      setEnrollSuccessInfo(null);
      setToast(null);
      try {
        const res = await fetch("/api/student/register-exam", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            examId,
            ...(promoCode ? { promoCode } : {}),
            ...(payWithWallet ? { payWithWallet: true } : {}),
            ...(usePartialWallet ? { usePartialWallet: true } : {}),
          }),
        });
        const rawText = await res.text();
        let json: {
          error?: string;
          code?: string;
          autoApproved?: boolean;
          paidViaWallet?: boolean;
          registration?: { id?: string; regNo?: string };
          exam?: { title?: string };
        } = {};
        try {
          json = rawText ? JSON.parse(rawText) : {};
        } catch {
          json = { error: `Server error (${res.status}). Please try again.` };
        }

        if (!res.ok) {
          const errMsg = json.error ?? `Enrollment failed (${res.status}). Please try again.`;
          if (json.code === "PROFILE_INCOMPLETE") {
            setEnrollTargetExam(null);
            setPendingApplyExamId(examId);
            setProfileGateOpen(true);
            setToast({ type: "error", text: errMsg });
            return;
          }
          // Show error BOTH inside the open modal AND as a toast!
          setEnrollSubmitError(errMsg);
          setToast({ type: "error", text: errMsg });
          return;
        }

        const regNo = json.registration?.regNo ?? "CONFIRMED";
        const examTitle = json.exam?.title ?? "your exam";
        const autoApproved = Boolean(json.autoApproved);
        trackEvent("exam_enroll", {
          exam_id: examId,
          auto_approved: autoApproved,
          has_promo: Boolean(promoCode),
        });

        const refreshed = await fetchDashboardData();
        if (refreshed) {
          setData(refreshed);
          const createdReg = refreshed.registrations.find(
            (r) => r.id === json.registration?.id
          );
          if (autoApproved) {
            setEnrollSuccessInfo({ regNo, examTitle, autoApproved: true });
            setActiveTab("applied");
            setAppliedFilter("APPROVED");
            setToast({
              type: "success",
              text: json.paidViaWallet
                ? `Paid via Wallet & directly enrolled in ${examTitle}! Reg. No.: ${regNo}. Seat confirmed instantly!`
                : `Directly enrolled in ${examTitle}! Reg. No.: ${regNo}. Your seat is confirmed — no payment proof needed!`,
            });
            return;
          }
          setEnrollTargetExam(null);
          setEnrollPromoInput("");
          setEnrollPromoApplied(null);
          setEnrollPromoError(null);
          setEnrollSubmitError(null);
          if (createdReg && createdReg.payment) {
            setUploadTarget(createdReg);
          }
        } else if (autoApproved) {
          setEnrollSuccessInfo({ regNo, examTitle, autoApproved: true });
          return;
        } else {
          setEnrollTargetExam(null);
        }

        setToast({
          type: "success",
          text: `Applied successfully! Reg. No.: ${regNo}. Complete UPI payment to confirm your seat.`,
        });
      } catch {
        const netErr = "Network error while enrolling. Please check your connection and try again.";
        setEnrollSubmitError(netErr);
        setToast({ type: "error", text: netErr });
      } finally {
        setEnrollingId(null);
      }
    },
    [fetchDashboardData]
  );

  const handleWalletBalanceChange = useCallback((newBal: number) => {
    setData((prev) => {
      if (!prev || prev.walletAvailableBalance === newBal) return prev;
      return { ...prev, walletAvailableBalance: newBal };
    });
  }, []);

  const handlePayExistingRegWithWallet = async (reg: DashboardReg) => {
    setPayingWalletRegId(reg.id);
    setToast(null);
    try {
      const res = await fetch(`/api/student/registrations/${reg.id}/pay-wallet`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({
          type: "error",
          text: json.error ?? "Failed to pay using wallet.",
        });
        return;
      }
      // Instant optimistic state update — zero wait for refresh!
      setData((prev) => {
        if (!prev) return prev;
        const nextRegs = prev.registrations.map((r) =>
          r.id === reg.id
            ? {
                ...r,
                status: "APPROVED" as const,
                paymentConfirmed: true,
                rejectionReason: undefined,
                walletAmountUsed: (r.walletAmountUsed ?? 0) + reg.feeAmount,
                feeAmount: 0,
                payment: null,
              }
            : r
        );
        return {
          ...prev,
          registrations: nextRegs,
          approvedExams: nextRegs.filter((r) => r.status === "APPROVED" && r.exam),
          walletAvailableBalance:
            typeof json.newAvailableBalance === "number"
              ? json.newAvailableBalance
              : Math.max(0, (prev.walletAvailableBalance ?? 0) - reg.feeAmount),
        };
      });
      setAppliedFilter("APPROVED");
      emitRefreshNotifications();
      setToast({
        type: "success",
        text: `Paid ${formatINR(reg.feeAmount)} from Wallet for ${reg.exam?.title ?? reg.regNo}! Seat confirmed instantly — no screenshot required.`,
      });
      loadDashboard(true, false);
    } catch {
      setToast({ type: "error", text: "Network error while paying with wallet." });
    } finally {
      setPayingWalletRegId(null);
    }
  };

  const handleValidateEnrollPromo = async () => {
    if (!enrollTargetExam || !enrollPromoInput.trim()) return;
    setEnrollPromoChecking(true);
    setEnrollPromoError(null);
    setEnrollPromoApplied(null);
    try {
      const res = await fetch("/api/promo/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: enrollPromoInput.trim().toUpperCase(),
          examId: enrollTargetExam.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEnrollPromoError(json.error ?? "Invalid promo code.");
        return;
      }
      setEnrollPromoApplied(json);
    } catch {
      setEnrollPromoError("Network error while checking promo code.");
    } finally {
      setEnrollPromoChecking(false);
    }
  };

  const handleApplyExam = useCallback(
    async (examId: string, userOverride?: SafeUser) => {
      const activeUser = userOverride ?? data?.user;
      if (activeUser && !getMissingProfileFields(activeUser).isComplete) {
        setPendingApplyExamId(examId);
        setProfileGateOpen(true);
        return;
      }

      const foundExam = data?.availableExams.find((e) => e.id === examId);
      if (foundExam) {
        setEnrollPromoInput("");
        setEnrollPromoError(null);
        setEnrollPromoApplied(null);
        setEnrollSubmitError(null);
        setEnrollSuccessInfo(null);
        setEnrollTargetExam(foundExam);
        return;
      }

      await submitEnrollWithPromo(examId);
    },
    [data?.availableExams, data?.user, submitEnrollWithPromo]
  );

  // Auto-open profile completion popup once when a student lands with an incomplete profile
  useEffect(() => {
    if (!data || autoPromptedProfileRef.current) return;
    if (!getMissingProfileFields(data.user).isComplete) {
      autoPromptedProfileRef.current = true;
      queueMicrotask(() => setProfileGateOpen(true));
    }
  }, [data]);

  // If redirected from landing page with ?apply=<examId>, jump to All Exams and focus it once
  useEffect(() => {
    if (!data || !applyExamIdParam || autoAppliedRef.current) return;
    autoAppliedRef.current = true;
    const isAlreadyApplied = data.registrations.some((r) => r.examId === applyExamIdParam);
    if (isAlreadyApplied) {
      queueMicrotask(() => setActiveTab("applied"));
      return;
    }
    const openMatch = data.availableExams.find((e) => e.id === applyExamIdParam);
    if (openMatch) {
      queueMicrotask(() => {
        setActiveTab("exams");
        setExamSearch(openMatch.code);
      });
    }
  }, [data, applyExamIdParam]);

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
      setToast({ type: "error", text: "Could not sign out. Please try again." });
    }
  };

  const navigateTab = (tab: TabId) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const jumpToScorecard = (examId: string) => {
    setScorecardExamId(examId);
    navigateTab("history");
  };

  // Derived collections & analytics
  const allCatalogExams = useMemo(() => {
    if (!data) return [];
    const list: { exam: Exam & { questionCount: number; totalMarks: number }; reg?: DashboardReg }[] =
      [];

    for (const exam of data.availableExams) {
      list.push({ exam });
    }
    for (const reg of data.registrations) {
      if (reg.exam && reg.exam.status !== "ARCHIVED") {
        list.push({ exam: reg.exam, reg });
      }
    }

    const rankOrder: Record<string, number> = {
      LIVE: 0,
      UPCOMING: 1,
      COMPLETED: 2,
      ARCHIVED: 3,
    };

    return list.sort((a, b) => {
      const diff = (rankOrder[a.exam.status] ?? 9) - (rankOrder[b.exam.status] ?? 9);
      if (diff !== 0) return diff;
      return new Date(a.exam.examDate).getTime() - new Date(b.exam.examDate).getTime();
    });
  }, [data]);

  const filteredCatalogExams = useMemo(() => {
    const q = examSearch.trim().toLowerCase();
    return allCatalogExams.filter(({ exam, reg }) => {
      if (examFilter === "OPEN" && reg) return false;
      if (examFilter === "APPLIED" && !reg) return false;
      if (examFilter === "LIVE" && exam.status !== "LIVE") return false;
      if (examFilter === "UPCOMING" && exam.status !== "UPCOMING") return false;
      if (examFilter === "COMPLETED" && exam.status !== "COMPLETED") return false;
      if (q) {
        const hay = `${exam.title} ${exam.code} ${exam.category} ${exam.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allCatalogExams, examFilter, examSearch]);

  const filteredApplied = useMemo(() => {
    if (!data) return [];
    return data.registrations.filter((r) => {
      if (appliedFilter === "APPROVED") return r.status === "APPROVED";
      if (appliedFilter === "ACTION_NEEDED")
        return r.status === "AWAITING_SCREENSHOT" || r.status === "REJECTED";
      if (appliedFilter === "PENDING_APPROVAL") return r.status === "PENDING_APPROVAL";
      if (appliedFilter === "REJECTED") return r.status === "REJECTED";
      return true;
    });
  }, [data, appliedFilter]);

  const attemptHistory = useMemo(() => {
    if (!data) return [];
    return data.registrations
      .filter((r) => r.attempt && r.exam)
      .sort(
        (a, b) =>
          new Date(b.attempt!.startedAt).getTime() - new Date(a.attempt!.startedAt).getTime()
      );
  }, [data]);

  const filteredResults = useMemo(() => {
    if (!data) return [];
    if (scorecardExamId === "ALL") return data.results;
    return data.results.filter((r) => r.examId === scorecardExamId);
  }, [data, scorecardExamId]);

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-[#F7F8FC]">
        <Navbar />
        <div className="flex h-[70vh] flex-col items-center justify-center gap-3 text-sm font-semibold text-slate-600">
          <Loader2 className="h-6 w-6 animate-spin text-[#2B4EFF]" />
          Loading your student dashboard...
        </div>
      </div>
    );
  }

  if (!data) return null;

  const rejectedRegs = data.registrations.filter((r) => r.status === "REJECTED");
  const awaitingPaymentRegs = data.registrations.filter(
    (r) => r.status === "AWAITING_SCREENSHOT"
  );
  const pendingReviewRegs = data.registrations.filter(
    (r) => r.status === "PENDING_APPROVAL"
  );
  const confirmedUpcomingRegs = data.approvedExams.filter(
    (r) => r.exam && !(r.attempt && r.attempt.status !== "IN_PROGRESS")
  );

  const actionNeededCount = rejectedRegs.length + awaitingPaymentRegs.length;
  const pendingApprovalCount = pendingReviewRegs.length;
  const liveReadyExams = data.approvedExams.filter(
    (r) =>
      r.exam?.status === "LIVE" &&
      (!r.attempt || r.attempt.status === "IN_PROGRESS")
  );
  const completedAttemptsCount = attemptHistory.filter(
    (r) => r.attempt?.status !== "IN_PROGRESS"
  ).length;
  const bestRank =
    data.results.length > 0 ? Math.min(...data.results.map((r) => r.rank)) : null;
  const avgAccuracy =
    data.results.length > 0
      ? Math.round(
          data.results.reduce((sum, r) => sum + r.accuracy, 0) / data.results.length
        )
      : null;
  const avgPercentage =
    data.results.length > 0
      ? Math.round(
          data.results.reduce((sum, r) => sum + r.percentage, 0) / data.results.length
        )
      : null;
  const qualifiedCount = data.results.filter((r) => r.passed).length;
  const profileCompletion = getProfileCompletion(data.user);

  const navItems: {
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number | string;
    badgeTone?: "blue" | "amber" | "emerald";
  }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    {
      id: "exams",
      label: "All Exams",
      icon: BookOpen,
      badge: data.availableExams.length > 0 ? data.availableExams.length : undefined,
      badgeTone: "blue",
    },
    {
      id: "applied",
      label: "Applied Exams",
      icon: ClipboardList,
      badge: actionNeededCount > 0 ? actionNeededCount : data.registrations.length || undefined,
      badgeTone: actionNeededCount > 0 ? "amber" : "emerald",
    },
    {
      id: "live-classes",
      label: "Live Classes",
      icon: Video,
    },
    {
      id: "stats",
      label: "Stats & Reports",
      icon: BarChart3,
    },
    {
      id: "history",
      label: "History & Scorecards",
      icon: History,
      badge: data.results.length > 0 ? data.results.length : undefined,
      badgeTone: "emerald",
    },
    {
      id: "wallet",
      label: "My Wallet",
      icon: Wallet,
      badge:
        (data.walletAvailableBalance ?? 0) > 0
          ? formatCompactINR(data.walletAvailableBalance ?? 0)
          : undefined,
      badgeTone: "emerald",
    },
    {
      id: "profile",
      label: "My Profile",
      icon: UserCircle2,
      badge: profileCompletion.percent < 100 ? `${profileCompletion.percent}%` : undefined,
      badgeTone: "amber",
    },
  ];

  const badgeClass = (tone?: "blue" | "amber" | "emerald") => {
    if (tone === "amber") return "bg-amber-100 text-amber-800";
    if (tone === "emerald") return "bg-emerald-100 text-emerald-700";
    return "bg-indigo-100 text-[#2B4EFF]";
  };

  return (
    <div className="min-h-screen bg-[#F4F6FB]">
      <Navbar
        siteName={data.settings.siteName}
        initialUser={{ name: data.user.name, role: data.user.role }}
      />

      <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        {/* Mobile Header Bar */}
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm lg:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2B4EFF] to-[#4F46E5] text-xs font-extrabold text-white">
              {getInitials(data.user.name) || "S"}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-[#0B1221]">
                {data.user.name}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {navItems.find((n) => n.id === activeTab)?.label}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell userId={data.user.id} />
            <button
              type="button"
              onClick={() => loadDashboard(true)}
              aria-label="Refresh dashboard"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle dashboard menu"
              className="rounded-xl bg-[#0B1221] p-2 text-white"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg lg:hidden">
            <nav className="space-y-1">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTab(item.id)}
                    className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${
                      active
                        ? "bg-[#2B4EFF] text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        title={
                          item.id === "wallet"
                            ? formatINR(data.walletAvailableBalance ?? 0)
                            : undefined
                        }
                        className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                          active ? "bg-white/20 text-white" : badgeClass(item.badgeTone)
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
              <Link
                href="/daily-quiz"
                onClick={() => setMobileMenuOpen(false)}
                className="flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-sm font-extrabold text-amber-800 transition hover:bg-amber-100"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Zap className="h-4 w-4 shrink-0 text-amber-600" />
                  <span className="truncate">Daily 50-Q Quiz</span>
                </span>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                  SSC CGL
                </span>
              </Link>
              <button
                type="button"
                disabled={loggingOut}
                onClick={handleLogout}
                className="mt-2 flex w-full items-center gap-2.5 rounded-xl border-t border-slate-100 px-3.5 pt-3 pb-2 text-sm font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
              >
                {loggingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
                {loggingOut ? "Signing Out..." : "Sign Out"}
              </button>
            </nav>
          </div>
        )}

        <div className="flex gap-6 lg:items-start">
          {/* Desktop Persistent Sidebar */}
          <aside className="sticky top-22 z-20 hidden w-68 shrink-0 flex-col rounded-3xl border border-slate-200 bg-white p-4 shadow-sm lg:flex">
            {/* Profile mini-card */}
            <div className="rounded-2xl bg-gradient-to-br from-[#060B18] to-[#13214A] p-4 text-white">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2B4EFF] to-[#6366F1] text-sm font-extrabold text-white shadow-sm">
                    {getInitials(data.user.name) || "S"}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold">{data.user.name}</p>
                    <p className="truncate text-[11px] text-slate-300">{data.user.email}</p>
                  </div>
                </div>
                <NotificationBell userId={data.user.id} align="left" />
              </div>
              <div className="mt-3.5">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-300">
                  <span>Profile Completion</span>
                  <span className="text-amber-300">{profileCompletion.percent}%</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full ${
                      profileCompletion.percent === 100 ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                    style={{ width: `${profileCompletion.percent}%` }}
                  />
                </div>
              </div>
            </div>

            <nav className="mt-4 space-y-1">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTab(item.id)}
                    className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${
                      active
                        ? "bg-[#2B4EFF] text-white shadow-sm shadow-[#2B4EFF]/25"
                        : "text-slate-600 hover:bg-slate-100 hover:text-[#0B1221]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        title={
                          item.id === "wallet"
                            ? formatINR(data.walletAvailableBalance ?? 0)
                            : undefined
                        }
                        className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                          active ? "bg-white/20 text-white" : badgeClass(item.badgeTone)
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
              <Link
                href="/daily-quiz"
                className="mt-2 flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-sm font-extrabold text-amber-800 transition hover:bg-amber-100"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Zap className="h-4 w-4 shrink-0 text-amber-600" />
                  <span className="truncate">Daily 50-Q Quiz</span>
                </span>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                  SSC
                </span>
              </Link>
            </nav>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => loadDashboard(true)}
                disabled={refreshing}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>{refreshing ? "Syncing..." : "Live Sync Active"}</span>
                <RefreshCw className={`h-3 w-3 text-slate-500 ${refreshing ? "animate-spin" : ""}`} />
              </button>
              <button
                type="button"
                disabled={loggingOut}
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-100 bg-rose-50/70 px-3 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-100 disabled:opacity-60"
              >
                {loggingOut ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                {loggingOut ? "Signing Out..." : "Sign Out"}
              </button>
            </div>
          </aside>

          {/* Main Content Area */}
          <main className="min-w-0 flex-1 space-y-6">
            {/* Global Toast */}
            {toast && (
              <div
                className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-sm ${
                  toast.type === "error"
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800"
                }`}
              >
                <span className="flex items-center gap-2">
                  {toast.type === "error" ? (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                  {toast.text}
                </span>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="rounded-lg p-1 hover:bg-black/5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* ============ TAB 1: OVERVIEW ============ */}
            {activeTab === "overview" && (
              <div className="space-y-6">
                {/* Welcome Hero */}
                <section className="relative overflow-hidden rounded-3xl bg-[#060B18] p-6 text-white shadow-sm sm:p-8">
                  <div className="hero-grid-bg pointer-events-none absolute inset-0 opacity-60" />
                  <div className="pointer-events-none absolute -top-24 right-0 h-64 w-64 rounded-full bg-[#2B4EFF]/35 blur-3xl" />
                  <div className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-amber-500/20 blur-3xl" />

                  <div className="relative flex flex-wrap items-center justify-between gap-6">
                    <div className="max-w-xl">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold text-amber-300">
                        <Trophy className="h-3.5 w-3.5" /> Student Portal
                      </span>
                      <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                        Welcome back, {data.user.name.split(" ")[0]}!
                      </h1>
                      <p className="mt-1.5 text-sm text-slate-300">
                        {data.user.college
                          ? `${data.user.college}${data.user.course ? ` • ${data.user.course}` : ""}${data.user.branch ? ` (${data.user.branch})` : ""}`
                          : "Complete your academic profile, explore competitive exams, and track your scorecards all in one place."}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => navigateTab("exams")}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-3 text-xs font-extrabold text-white shadow-lg shadow-[#2B4EFF]/30 transition hover:bg-[#1E38CC]"
                      >
                        <BookOpen className="h-4 w-4" /> Browse All Exams
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateTab("profile")}
                        className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-xs font-bold text-white transition hover:bg-white/20"
                      >
                        <UserCircle2 className="h-4 w-4" /> Manage Profile
                      </button>
                      <Link
                        href="/daily-quiz"
                        className="inline-flex items-center gap-2 rounded-xl border border-amber-300/50 bg-amber-500/20 px-5 py-3 text-xs font-extrabold text-amber-200 transition hover:bg-amber-500/30"
                      >
                        <Zap className="h-4 w-4" /> Daily 50-Q Quiz
                      </Link>
                      <Link
                        href="/practice"
                        className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-5 py-3 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                      >
                        <Play className="h-4 w-4" /> Practice Mock
                      </Link>
                    </div>
                  </div>
                </section>

                {/* KPI Grid — 2nd row right after Welcome section */}
                <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
                  <StatCard label="Applied Exams" value={data.registrations.length} tone="slate" />
                  <StatCard
                    label="Approved / Ready"
                    value={data.approvedExams.length}
                    tone="emerald"
                  />
                  <StatCard
                    label="Pending Review"
                    value={pendingApprovalCount}
                    tone="blue"
                  />
                  <StatCard
                    label="Action Needed"
                    value={actionNeededCount}
                    tone={actionNeededCount > 0 ? "amber" : "slate"}
                  />
                  <StatCard
                    label="Best Rank"
                    value={bestRank !== null ? `#${bestRank}` : "—"}
                    tone="amber"
                  />
                  <StatCard
                    label="Avg Accuracy"
                    value={avgAccuracy !== null ? `${avgAccuracy}%` : "—"}
                    tone="blue"
                  />
                </section>

                {/* Live exam launch alert */}
                {liveReadyExams.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                        <Play className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-sm font-extrabold text-emerald-900">
                          {liveReadyExams[0].attempt?.status === "IN_PROGRESS"
                            ? `Resume Live Exam: ${liveReadyExams[0].exam!.title}`
                            : `Exam Is LIVE Now: ${liveReadyExams[0].exam!.title}`}
                        </p>
                        <p className="text-xs text-emerald-700">
                          Reg. No. {liveReadyExams[0].regNo} •{" "}
                          {liveReadyExams[0].exam!.durationMinutes} min proctored session
                        </p>
                      </div>
                    </div>
                    <Link
                      href={`/exam/${liveReadyExams[0].examId}`}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {liveReadyExams[0].attempt?.status === "IN_PROGRESS"
                        ? "Resume Exam"
                        : "Launch Exam Now"}
                    </Link>
                  </div>
                )}

                {/* HIGHLIGHT 1: REJECTED PAYMENTS — ENCOURAGE IMMEDIATE RE-UPLOAD */}
                {rejectedRegs.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-rose-700">
                        <AlertTriangle className="h-4 w-4" />
                        Payment Rejected — Re-upload to Secure Your Seat ({rejectedRegs.length})
                      </h2>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                      {rejectedRegs.map((reg) => (
                        <div
                          key={reg.id}
                          className="rounded-3xl border-2 border-rose-300 bg-gradient-to-br from-rose-50 via-white to-rose-50/60 p-5 shadow-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                                Action Required
                              </span>
                              <span className="font-mono text-xs font-extrabold text-[#2B4EFF]">
                                {reg.regNo}
                              </span>
                            </div>
                            {reg.exam && (
                              <CountdownTimer
                                targetIso={reg.exam.examDate}
                                isLive={reg.exam.status === "LIVE"}
                                variant="compact"
                                tone="rose"
                              />
                            )}
                          </div>

                          <h3 className="mt-2.5 text-lg font-extrabold text-[#0B1221]">
                            {reg.exam?.title ?? "Competitive Exam"}
                          </h3>

                          {reg.rejectionReason && (
                            <div className="mt-2.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                              <span className="font-extrabold">Admin Note: </span>
                              {reg.rejectionReason}
                            </div>
                          )}

                          <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                            Don&apos;t miss out on the{" "}
                            <strong className="text-amber-700">
                              {formatINR(reg.exam?.prizeAmount ?? 10000)} topper prize
                            </strong>
                            ! Upload a clear UPI payment screenshot showing the UTR/Transaction ID
                            and amount ({formatINR(reg.feeAmount)}) for quick re-approval.
                          </p>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-rose-200/70 pt-3.5">
                            <span className="text-xs font-bold text-slate-600">
                              Fee: <strong className="text-[#0B1221]">{formatINR(reg.feeAmount)}</strong>
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              {reg.feeAmount > 0 &&
                                data.walletTableReady &&
                                (data.walletAvailableBalance ?? 0) >= reg.feeAmount && (
                                  <button
                                    type="button"
                                    disabled={payingWalletRegId === reg.id}
                                    onClick={() => handlePayExistingRegWithWallet(reg)}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                                  >
                                    {payingWalletRegId === reg.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Wallet className="h-3.5 w-3.5" />
                                    )}
                                    Pay {formatINR(reg.feeAmount)} via Wallet
                                  </button>
                                )}
                              {reg.payment && (
                                <button
                                  type="button"
                                  onClick={() => setUploadTarget(reg)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-rose-700"
                                >
                                  <Upload className="h-3.5 w-3.5" />
                                  Re-upload Payment Screenshot
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* HIGHLIGHT 2: CONFIRMED / APPROVED EXAMS WITH LIVE COUNTDOWN */}
                {confirmedUpcomingRegs.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        Confirmed &amp; Approved Exams ({confirmedUpcomingRegs.length})
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedFilter("APPROVED");
                          navigateTab("applied");
                        }}
                        className="text-xs font-bold text-emerald-700 hover:underline"
                      >
                        View All →
                      </button>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                      {confirmedUpcomingRegs.map((reg) => {
                        const exam = reg.exam!;
                        const isLive = exam.status === "LIVE";
                        const inProgress = reg.attempt?.status === "IN_PROGRESS";
                        return (
                          <div
                            key={reg.id}
                            className="flex flex-col justify-between rounded-3xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50/80 via-white to-white p-5 shadow-sm"
                          >
                            <div>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                                    <ShieldCheck className="h-3 w-3" /> Confirmed
                                  </span>
                                  <span className="font-mono text-xs font-extrabold text-[#2B4EFF]">
                                    {reg.regNo}
                                  </span>
                                </div>
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                                  <Trophy className="h-3 w-3" /> {formatINR(exam.prizeAmount)} Prize
                                </span>
                              </div>

                              <h3 className="mt-2.5 text-lg font-extrabold text-[#0B1221]">
                                {exam.title}
                              </h3>
                              <p className="mt-1 text-xs text-slate-600">
                                {formatDateTime(exam.examDate)} • {exam.durationMinutes} min timer •
                                Fullscreen Proctored
                              </p>

                              <div className="mt-4">
                                <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                                  {isLive ? "Exam Status" : "Countdown to Exam"}
                                </p>
                                <CountdownTimer
                                  targetIso={exam.examDate}
                                  isLive={isLive}
                                  variant="blocks"
                                  tone="emerald"
                                />
                              </div>
                            </div>

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/70 pt-3.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-bold text-emerald-800">
                                  Your seat is locked &amp; verified.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const url = `${window.location.origin}/signup?examId=${exam.id}`;
                                    const text = `I'm registered for ${exam.title} (${exam.code}) on Apex Scholar Arena! Topper wins ${formatINR(exam.prizeAmount)}. Join me:\n${url}`;
                                    window.open(
                                      `https://wa.me/?text=${encodeURIComponent(text)}`,
                                      "_blank",
                                      "noopener,noreferrer"
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[10px] font-bold text-emerald-800 transition hover:bg-emerald-100"
                                >
                                  <Share2 className="h-3 w-3" /> Invite Friends
                                </button>
                              </div>
                              {inProgress ? (
                                <Link
                                  href={`/exam/${exam.id}`}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
                                >
                                  <Play className="h-3.5 w-3.5" /> Resume Exam
                                </Link>
                              ) : isLive ? (
                                <Link
                                  href={`/exam/${exam.id}`}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#1E38CC]"
                                >
                                  <Play className="h-3.5 w-3.5" /> Launch Proctored Exam
                                </Link>
                              ) : (
                                <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800">
                                  Starts when exam goes LIVE
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* HIGHLIGHT 3: APPLIED — COMPLETE PAYMENT & UPLOAD SCREENSHOT */}
                {awaitingPaymentRegs.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-amber-700">
                        <Upload className="h-4 w-4" />
                        Applied — Complete Payment to Confirm Seat ({awaitingPaymentRegs.length})
                      </h2>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                      {awaitingPaymentRegs.map((reg) => (
                        <div
                          key={reg.id}
                          className="rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50/80 via-white to-indigo-50/40 p-5 shadow-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                                Payment Pending
                              </span>
                              <span className="font-mono text-xs font-extrabold text-[#2B4EFF]">
                                {reg.regNo}
                              </span>
                            </div>
                            {reg.exam && (
                              <CountdownTimer
                                targetIso={reg.exam.examDate}
                                isLive={reg.exam.status === "LIVE"}
                                variant="compact"
                                tone="amber"
                              />
                            )}
                          </div>

                          <h3 className="mt-2.5 text-lg font-extrabold text-[#0B1221]">
                            {reg.exam?.title ?? "Competitive Exam"}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            You&apos;re one step away! Pay{" "}
                            <strong className="text-[#0B1221]">{formatINR(reg.feeAmount)}</strong>{" "}
                            via Google Pay, PhonePe, or Paytm and upload your screenshot so the
                            admin can approve your seat and unlock the{" "}
                            <strong className="text-amber-700">
                              {formatINR(reg.exam?.prizeAmount ?? 10000)} topper prize
                            </strong>{" "}
                            exam.
                          </p>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/70 pt-3.5">
                            <span className="text-xs font-bold text-slate-600">
                              {reg.exam ? formatDateTime(reg.exam.examDate) : "Upcoming Exam"}
                            </span>
                            {reg.payment && (
                              <button
                                type="button"
                                onClick={() => setUploadTarget(reg)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#1E38CC]"
                              >
                                <Upload className="h-3.5 w-3.5" />
                                Pay &amp; Upload Screenshot
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* HIGHLIGHT 4: PENDING ADMIN VERIFICATION */}
                {pendingReviewRegs.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-5 py-4 text-sm text-indigo-950">
                    <div className="flex items-center gap-3">
                      <Clock className="h-5 w-5 shrink-0 text-[#2B4EFF]" />
                      <div>
                        <p className="text-xs font-extrabold">
                          {pendingReviewRegs.length} Payment Screenshot
                          {pendingReviewRegs.length > 1 ? "s" : ""} Under Admin Verification
                        </p>
                        <p className="text-[11px] text-indigo-800/80">
                          {pendingReviewRegs.map((r) => r.regNo).join(", ")} — once approved, your
                          exam moves to Confirmed &amp; Approved with its live countdown!
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedFilter("PENDING_APPROVAL");
                        navigateTab("applied");
                      }}
                      className="rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#2B4EFF] shadow-sm ring-1 ring-indigo-200 hover:bg-indigo-50"
                    >
                      Check Status
                    </button>
                  </div>
                )}

                {profileCompletion.percent < 100 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-5 py-3.5">
                    <div className="flex items-center gap-2.5 text-xs font-semibold text-indigo-900">
                      <UserCircle2 className="h-5 w-5 shrink-0 text-[#2B4EFF]" />
                      <span>
                        Your profile is <strong>{profileCompletion.percent}% complete</strong>. Add
                        your college, course, and roll number for merit certificates.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingApplyExamId(null);
                        setProfileGateOpen(true);
                      }}
                      className="rounded-xl bg-[#2B4EFF] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1E38CC]"
                    >
                      Complete Profile Now
                    </button>
                  </div>
                )}

                {/* Two-column quick overview */}
                <div className="grid gap-6 xl:grid-cols-12">
                  {/* Upcoming / Open Exams */}
                  <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-7">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-extrabold text-[#0B1221]">
                          Explore Open Exams
                        </h2>
                        <p className="text-xs text-slate-500">
                          Apply directly from your dashboard and pay via UPI QR.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateTab("exams")}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#2B4EFF] hover:underline"
                      >
                        View all <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {data.availableExams.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                        You have already applied to all currently open exams.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {data.availableExams.slice(0, 3).map((exam) => {
                          const meta = getExamStatusMeta(exam.status);
                          return (
                            <div
                              key={exam.id}
                              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 p-4 transition hover:border-indigo-200 hover:bg-indigo-50/20"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-[11px] font-bold text-[#2B4EFF]">
                                    {exam.code}
                                  </span>
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.bg} ${meta.text} ${meta.border}`}
                                  >
                                    {meta.label}
                                  </span>
                                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                                    Prize: {formatINR(exam.prizeAmount)}
                                  </span>
                                </div>
                                <p className="mt-1 truncate text-sm font-extrabold text-[#0B1221]">
                                  {exam.title}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {formatDateTime(exam.examDate)} • {exam.durationMinutes} min
                                  {exam.questionCount > 0 ? ` • ${exam.questionCount} MCQs` : ""}
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-base font-extrabold text-[#0B1221]">
                                  {formatINR(exam.fee)}
                                </span>
                                <button
                                  type="button"
                                  disabled={enrollingId === exam.id}
                                  onClick={() => handleApplyExam(exam.id)}
                                  className="rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1E38CC] disabled:opacity-50"
                                >
                                  {enrollingId === exam.id ? "Applying..." : "Apply Now"}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Recent Scorecards */}
                  <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-5">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-extrabold text-[#0B1221]">
                          Recent Scorecards
                        </h2>
                        <p className="text-xs text-slate-500">
                          Your latest published exam results.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateTab("history")}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#2B4EFF] hover:underline"
                      >
                        All history <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {data.results.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
                        <Award className="mx-auto h-8 w-8 text-slate-300" />
                        <p className="mt-2 text-xs font-semibold text-slate-600">
                          No published scorecards yet
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Complete an exam and your rank card & answer key will stay saved here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {data.results.slice(0, 3).map((res) => (
                          <button
                            key={res.id}
                            type="button"
                            onClick={() => jumpToScorecard(res.examId)}
                            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 text-left transition hover:border-indigo-200 hover:bg-indigo-50/30"
                          >
                            <div className="min-w-0">
                              <span className="font-mono text-[10px] font-bold text-[#2B4EFF]">
                                {res.examCode}
                              </span>
                              <p className="truncate text-sm font-extrabold text-[#0B1221]">
                                {res.examTitle}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                Score: <strong>{res.score}/{res.totalMarks}</strong> • Accuracy:{" "}
                                <strong>{res.accuracy}%</strong>
                              </p>
                            </div>
                            <div className="shrink-0 rounded-xl bg-amber-50 px-3 py-1.5 text-center ring-1 ring-amber-200">
                              <p className="text-[10px] font-bold uppercase text-amber-700">Rank</p>
                              <p className="text-base font-extrabold leading-tight text-amber-800">
                                #{res.rank}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            )}

            {/* ============ TAB 2: ALL EXAMS CATALOG ============ */}
            {activeTab === "exams" && (
              <div className="space-y-5">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-extrabold text-[#0B1221]">
                        All Competitive Exams
                      </h1>
                      <p className="mt-1 text-xs text-slate-500">
                        Browse every available exam, apply in one click, and complete UPI payment
                        whenever ready.
                      </p>
                    </div>
                    <div className="relative w-full sm:w-72">
                      <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={examSearch}
                        onChange={(e) => setExamSearch(e.target.value)}
                        placeholder="Search exam name, code, category..."
                        className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-xs outline-none focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {(
                      [
                        { id: "ALL", label: `All (${allCatalogExams.length})` },
                        { id: "OPEN", label: `Open to Apply (${data.availableExams.length})` },
                        { id: "LIVE", label: "Live Now" },
                        { id: "UPCOMING", label: "Upcoming" },
                        { id: "APPLIED", label: `Applied (${data.registrations.length})` },
                        { id: "COMPLETED", label: "Completed" },
                      ] as { id: ExamCatalogFilter; label: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setExamFilter(f.id)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                          examFilter === f.id
                            ? "bg-[#0B1221] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredCatalogExams.length === 0 ? (
                  <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                    <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
                    <p className="mt-3 text-sm font-bold text-[#0B1221]">
                      No exams match your filter
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try clearing the search query or selecting a different status filter.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-5 md:grid-cols-2">
                    {filteredCatalogExams.map(({ exam, reg }) => {
                      const examMeta = getExamStatusMeta(exam.status);
                      const regMeta = reg ? getRegistrationStatusMeta(reg.status) : null;
                      const needsUpload =
                        reg &&
                        (reg.status === "AWAITING_SCREENSHOT" || reg.status === "REJECTED");
                      const isLiveReady =
                        reg &&
                        reg.status === "APPROVED" &&
                        exam.status === "LIVE" &&
                        (!reg.attempt || reg.attempt.status === "IN_PROGRESS");

                      return (
                        <article
                          key={exam.id}
                          className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-200"
                        >
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#2B4EFF]">
                                  {exam.code}
                                </span>
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                  {exam.category}
                                </span>
                              </div>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${examMeta.bg} ${examMeta.text} ${examMeta.border}`}
                              >
                                {examMeta.label}
                              </span>
                            </div>

                            <h2 className="mt-3 text-lg font-extrabold text-[#0B1221]">
                              {exam.title}
                            </h2>
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                              {exam.description}
                            </p>

                            <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl bg-slate-50 p-3.5 text-xs text-slate-600">
                              <div className="flex items-center gap-1.5">
                                <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span className="truncate">{formatDateTime(exam.examDate)}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span>{exam.durationMinutes} min duration</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                                <span className="font-bold text-amber-700">
                                  Prize: {formatINR(exam.prizeAmount)}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Target className="h-3.5 w-3.5 shrink-0 text-[#2B4EFF]" />
                                <span>
                                  {exam.questionCount > 0
                                    ? `${exam.questionCount} MCQs`
                                    : "MCQ Pattern"}
                                  {exam.negativeMarks > 0
                                    ? ` • -${exam.negativeMarks} neg`
                                    : " • No neg"}
                                </span>
                              </div>
                            </div>

                            {reg && regMeta && (
                              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${regMeta.bg} ${regMeta.text} ${regMeta.border}`}
                                >
                                  Applied: {regMeta.label}
                                </span>
                                <span className="font-mono text-[11px] text-slate-500">
                                  {reg.regNo}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Registration Fee
                              </p>
                              <p className="text-xl font-extrabold text-[#0B1221]">
                                {formatINR(reg ? reg.feeAmount : exam.fee)}
                              </p>
                            </div>

                            {!reg ? (
                              exam.status === "COMPLETED" ? (
                                <span className="rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-500">
                                  Registration Closed
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={enrollingId === exam.id}
                                  onClick={() => handleApplyExam(exam.id)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#1E38CC] disabled:opacity-50"
                                >
                                  {enrollingId === exam.id ? (
                                    <>
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Applying...
                                    </>
                                  ) : (
                                    <>
                                      Apply Now <ArrowRight className="h-3.5 w-3.5" />
                                    </>
                                  )}
                                </button>
                              )
                            ) : reg.resultAvailable ? (
                              <button
                                type="button"
                                onClick={() => jumpToScorecard(exam.id)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-amber-600"
                              >
                                <Trophy className="h-3.5 w-3.5" /> View Scorecard
                              </button>
                            ) : isLiveReady ? (
                              <Link
                                href={`/exam/${exam.id}`}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                              >
                                <Play className="h-3.5 w-3.5" />
                                {reg.attempt?.status === "IN_PROGRESS"
                                  ? "Resume Exam"
                                  : "Launch Exam"}
                              </Link>
                            ) : needsUpload && reg.payment ? (
                              <div className="flex flex-wrap items-center gap-2">
                                {reg.feeAmount > 0 &&
                                  data.walletTableReady &&
                                  (data.walletAvailableBalance ?? 0) >= reg.feeAmount && (
                                    <button
                                      type="button"
                                      disabled={payingWalletRegId === reg.id}
                                      onClick={() => handlePayExistingRegWithWallet(reg)}
                                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                                    >
                                      {payingWalletRegId === reg.id ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <Wallet className="h-3.5 w-3.5" />
                                      )}
                                      Pay via Wallet
                                    </button>
                                  )}
                                <button
                                  type="button"
                                  onClick={() => setUploadTarget(reg)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-amber-700"
                                >
                                  <Upload className="h-3.5 w-3.5" />
                                  {reg.status === "REJECTED" ? "Re-upload Proof" : "Pay & Upload"}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => navigateTab("applied")}
                                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                              >
                                View Application
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ============ TAB 3: APPLIED EXAMS ============ */}
            {activeTab === "applied" && (
              <div className="space-y-5">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-extrabold text-[#0B1221]">
                        My Applied Exams
                      </h1>
                      <p className="mt-1 text-xs text-slate-500">
                        Track verification status, upload payment proof, and launch approved live
                        exams.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTab("exams")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1E38CC]"
                    >
                      <BookOpen className="h-3.5 w-3.5" /> Apply to More Exams
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {(
                      [
                        { id: "ALL", label: `All (${data.registrations.length})` },
                        { id: "APPROVED", label: `Approved (${data.approvedExams.length})` },
                        { id: "ACTION_NEEDED", label: `Action Needed (${actionNeededCount})` },
                        {
                          id: "PENDING_APPROVAL",
                          label: `Pending Review (${pendingApprovalCount})`,
                        },
                        {
                          id: "REJECTED",
                          label: `Rejected (${data.registrations.filter((r) => r.status === "REJECTED").length})`,
                        },
                      ] as { id: AppliedFilter; label: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAppliedFilter(f.id)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                          appliedFilter === f.id
                            ? "bg-[#0B1221] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredApplied.length === 0 ? (
                  <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                    <ClipboardList className="mx-auto h-10 w-10 text-slate-300" />
                    <h2 className="mt-3 text-base font-extrabold text-[#0B1221]">
                      {data.registrations.length === 0
                        ? "You haven't applied to any exams yet"
                        : "No applications match this filter"}
                    </h2>
                    <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                      {data.registrations.length === 0
                        ? "Browse open competitive exams, apply in one click, and complete UPI payment to reserve your seat."
                        : "Try switching the status filter above to see your other applications."}
                    </p>
                    {data.registrations.length === 0 && (
                      <button
                        type="button"
                        onClick={() => navigateTab("exams")}
                        className="mt-5 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1E38CC]"
                      >
                        Browse All Exams
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredApplied.map((reg) => {
                      const regMeta = getRegistrationStatusMeta(reg.status);
                      const examMeta = reg.exam ? getExamStatusMeta(reg.exam.status) : null;
                      const needsUpload =
                        reg.status === "AWAITING_SCREENSHOT" || reg.status === "REJECTED";
                      const attempted = reg.attempt && reg.attempt.status !== "IN_PROGRESS";
                      const inProgress = reg.attempt?.status === "IN_PROGRESS";
                      const attemptMeta = reg.attempt
                        ? getAttemptStatusMeta(reg.attempt.status)
                        : null;

                      return (
                        <div
                          key={reg.id}
                          className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-xs font-extrabold text-[#2B4EFF]">
                                  {reg.regNo}
                                </span>
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${regMeta.bg} ${regMeta.text} ${regMeta.border}`}
                                >
                                  {regMeta.label}
                                </span>
                                {examMeta && (
                                  <span
                                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${examMeta.bg} ${examMeta.text} ${examMeta.border}`}
                                  >
                                    {examMeta.label}
                                  </span>
                                )}
                                {attemptMeta && (
                                  <span
                                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${attemptMeta.cls}`}
                                  >
                                    {attemptMeta.label}
                                  </span>
                                )}
                              </div>

                              <h2 className="mt-2.5 text-lg font-extrabold text-[#0B1221]">
                                {reg.exam?.title ?? "Competitive Exam"}
                              </h2>

                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                                <span>
                                  {(reg.walletAmountUsed ?? 0) > 0 ? (
                                    <>
                                      Split:{" "}
                                      <strong className="text-emerald-700">
                                        {formatINR(reg.walletAmountUsed ?? 0)} Wallet
                                      </strong>
                                      {reg.feeAmount > 0 && (
                                        <>
                                          {" + "}
                                          <strong className="text-slate-800">
                                            {formatINR(reg.feeAmount)} UPI
                                          </strong>
                                        </>
                                      )}
                                    </>
                                  ) : (
                                    <>
                                      Fee: <strong className="text-slate-800">{formatINR(reg.feeAmount)}</strong>
                                    </>
                                  )}
                                </span>
                                <span>Applied: {formatDateTime(reg.createdAt)}</span>
                                {reg.exam && (
                                  <span>
                                    Exam Date: {formatDateTime(reg.exam.examDate)} •{" "}
                                    {reg.exam.durationMinutes} min
                                  </span>
                                )}
                                {reg.utrNumber && (
                                  <span className="font-mono">UTR: {reg.utrNumber}</span>
                                )}
                                {reg.exam && !attempted && (
                                  <CountdownTimer
                                    targetIso={reg.exam.examDate}
                                    isLive={reg.exam.status === "LIVE"}
                                    variant="compact"
                                    tone={
                                      reg.status === "APPROVED"
                                        ? "emerald"
                                        : reg.status === "REJECTED"
                                          ? "rose"
                                          : reg.status === "AWAITING_SCREENSHOT"
                                            ? "amber"
                                            : "indigo"
                                    }
                                  />
                                )}
                              </div>

                              {reg.rejectionReason && (
                                <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                                  Admin Note: {reg.rejectionReason}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {reg.screenshotFilename && (
                                <a
                                  href={`/api/uploads/${reg.screenshotFilename}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" /> View Proof
                                </a>
                              )}

                              {needsUpload &&
                                reg.feeAmount > 0 &&
                                data.walletTableReady &&
                                (data.walletAvailableBalance ?? 0) >= reg.feeAmount && (
                                  <button
                                    type="button"
                                    disabled={payingWalletRegId === reg.id}
                                    onClick={() => handlePayExistingRegWithWallet(reg)}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                                  >
                                    {payingWalletRegId === reg.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Wallet className="h-3.5 w-3.5" />
                                    )}
                                    Pay {formatINR(reg.feeAmount)} via Wallet
                                  </button>
                                )}

                              {needsUpload && reg.payment && (
                                <button
                                  type="button"
                                  onClick={() => setUploadTarget(reg)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E38CC]"
                                >
                                  <Upload className="h-3.5 w-3.5" />
                                  {reg.status === "REJECTED"
                                    ? "Re-upload Screenshot"
                                    : "Pay & Upload Screenshot"}
                                </button>
                              )}

                              {reg.resultAvailable && reg.exam && (
                                <button
                                  type="button"
                                  onClick={() => jumpToScorecard(reg.exam!.id)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600"
                                >
                                  <Trophy className="h-3.5 w-3.5" /> View Scorecard
                                </button>
                              )}

                              {reg.status === "APPROVED" &&
                                reg.exam &&
                                !reg.resultAvailable &&
                                !attempted &&
                                (inProgress || reg.exam.status === "LIVE") && (
                                  <Link
                                    href={`/exam/${reg.exam.id}`}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                                  >
                                    <Play className="h-3.5 w-3.5" />
                                    {inProgress ? "Resume Exam" : "Launch Proctored Exam"}
                                  </Link>
                                )}
                            </div>
                          </div>

                          {reg.status === "APPROVED" &&
                            reg.exam?.status === "UPCOMING" &&
                            !attempted && (
                              <div className="mt-4 flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-semibold text-indigo-800">
                                <ShieldCheck className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
                                Seat confirmed! The Launch Exam button unlocks automatically when
                                the admin opens this exam LIVE.
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ============ TAB 4: HISTORY & EXAM-WISE SCORECARDS ============ */}
            {activeTab === "history" && (
              <div className="space-y-6">
                {/* Performance Summary */}
                <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
                  <StatCard label="Attempted" value={completedAttemptsCount} tone="slate" />
                  <StatCard label="Scorecards" value={data.results.length} tone="blue" />
                  <StatCard label="Qualified" value={qualifiedCount} tone="emerald" />
                  <StatCard
                    label="Best Rank"
                    value={bestRank !== null ? `#${bestRank}` : "—"}
                    tone="amber"
                  />
                  <StatCard
                    label="Avg Score %"
                    value={avgPercentage !== null ? `${avgPercentage}%` : "—"}
                    tone="blue"
                  />
                  <StatCard
                    label="Avg Accuracy"
                    value={avgAccuracy !== null ? `${avgAccuracy}%` : "—"}
                    tone="emerald"
                  />
                </section>

                {/* Unified Daily 50-Q Quiz & Live Exams Report */}
                <DailyQuizReportCard liveResults={data.results} />

                {/* Visual Score / Accuracy / Speed Progress Chart */}
                {data.results.length > 0 && <ProgressChart results={data.results} />}

                {/* Retry Wrong & Skipped Questions Self-Practice Quiz */}
                {data.results.length > 0 && <RetryWrongQuiz results={data.results} />}

                {/* Exam-Wise Scorecards */}
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div>
                      <h1 className="text-xl font-extrabold text-[#0B1221]">
                        Exam-Wise Scorecards & Answer Keys
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Permanent rank cards with full question-by-question answer review.
                      </p>
                    </div>
                    {data.results.length > 0 && (
                      <select
                        value={scorecardExamId}
                        onChange={(e) => setScorecardExamId(e.target.value)}
                        className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0B1221] outline-none focus:border-[#2B4EFF]"
                      >
                        <option value="ALL">All Exams ({data.results.length})</option>
                        {data.results.map((r) => (
                          <option key={r.id} value={r.examId}>
                            {r.examCode} — {r.examTitle}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {filteredResults.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                      <Trophy className="mx-auto h-10 w-10 text-slate-300" />
                      <h2 className="mt-3 text-base font-extrabold text-[#0B1221]">
                        No Published Scorecards Yet
                      </h2>
                      <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                        Once you submit an exam and results are published, your detailed
                        scorecard, rank, accuracy stats, and complete answer key stay permanently
                        available here.
                      </p>
                    </div>
                  ) : (
                    filteredResults.map((res) => (
                      <ResultReviewCard
                        key={res.id}
                        result={res}
                        defaultExpanded={scorecardExamId !== "ALL"}
                      />
                    ))
                  )}
                </section>

                {/* Complete Attempt History Table */}
                <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-100 px-6 py-5">
                    <h2 className="text-base font-extrabold text-[#0B1221]">
                      Complete Exam Attempt History
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Log of every exam you started or submitted, including proctoring status.
                    </p>
                  </div>

                  {attemptHistory.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-500">
                      You have not attempted any exam yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-6 py-3.5">Exam</th>
                            <th className="px-4 py-3.5">Reg. No.</th>
                            <th className="px-4 py-3.5">Started</th>
                            <th className="px-4 py-3.5">Status</th>
                            <th className="px-4 py-3.5">Strikes</th>
                            <th className="px-4 py-3.5">Scorecard</th>
                            <th className="px-6 py-3.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {attemptHistory.map((reg) => {
                            const att = reg.attempt!;
                            const attMeta = getAttemptStatusMeta(att.status);
                            const publishedRes = data.results.find(
                              (r) => r.examId === reg.examId
                            );
                            return (
                              <tr key={att.id} className="hover:bg-slate-50/70">
                                <td className="px-6 py-4">
                                  <p className="font-bold text-[#0B1221]">
                                    {reg.exam?.title ?? "Exam"}
                                  </p>
                                  <p className="font-mono text-[10px] text-[#2B4EFF]">
                                    {reg.exam?.code}
                                  </p>
                                </td>
                                <td className="px-4 py-4 font-mono text-slate-600">
                                  {reg.regNo}
                                </td>
                                <td className="px-4 py-4 text-slate-600 whitespace-nowrap">
                                  {formatDateTime(att.startedAt)}
                                </td>
                                <td className="px-4 py-4 whitespace-nowrap">
                                  <span
                                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${attMeta.cls}`}
                                  >
                                    {attMeta.label}
                                  </span>
                                </td>
                                <td className="px-4 py-4 font-semibold text-slate-700">
                                  {att.tabSwitchCount}
                                  {reg.exam ? ` / ${reg.exam.maxTabSwitches}` : ""}
                                </td>
                                <td className="px-4 py-4 whitespace-nowrap">
                                  {publishedRes ? (
                                    <span className="font-bold text-emerald-700">
                                      Rank #{publishedRes.rank} ({publishedRes.score}/
                                      {publishedRes.totalMarks})
                                    </span>
                                  ) : att.status === "IN_PROGRESS" ? (
                                    <span className="text-indigo-600 font-semibold">Live</span>
                                  ) : (
                                    <span className="text-slate-400">Pending publish</span>
                                  )}
                                </td>
                                <td className="px-6 py-4 text-right whitespace-nowrap">
                                  {publishedRes ? (
                                    <button
                                      type="button"
                                      onClick={() => setScorecardExamId(reg.examId)}
                                      className="font-bold text-[#2B4EFF] hover:underline"
                                    >
                                      Open Scorecard
                                    </button>
                                  ) : att.status === "IN_PROGRESS" && reg.exam ? (
                                    <Link
                                      href={`/exam/${reg.exam.id}`}
                                      className="font-bold text-emerald-600 hover:underline"
                                    >
                                      Resume
                                    </Link>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ============ TAB: LIVE CLASSES ============ */}
            {activeTab === "live-classes" && <LiveClassesTab />}

            {/* ============ TAB: STATS & ALL REPORTS ============ */}
            {activeTab === "stats" && (
              <div className="space-y-6">
                <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-extrabold text-[#2B4EFF]">
                        <BarChart3 className="h-3.5 w-3.5" /> Performance Analytics
                      </span>
                      <h2 className="mt-2 text-xl font-extrabold text-[#0B1221]">
                        My Stats &amp; Complete Reports
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Current month study consistency, live exam score trends, accuracy breakdown, and day-by-day Daily 50-Q SSC Quiz reports.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTab("history")}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      View Scorecards &amp; Certificates →
                    </button>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <StatCard
                      label="Exams Completed"
                      value={completedAttemptsCount}
                      tone="slate"
                    />
                    <StatCard
                      label="Best Rank"
                      value={bestRank !== null ? `#${bestRank}` : "—"}
                      tone="amber"
                    />
                    <StatCard
                      label="Avg Accuracy"
                      value={avgAccuracy !== null ? `${avgAccuracy}%` : "—"}
                      tone="blue"
                    />
                    <StatCard
                      label="Qualified Exams"
                      value={qualifiedCount}
                      tone="emerald"
                    />
                  </div>
                </section>

                {/* Current Month Calendar Heatmap (Daily Quiz + Live Class Attendance) */}
                <ConsistencyHeatmap />

                {/* Exam Score / Accuracy / Speed Trend Chart */}
                {data.results.length > 0 && (
                  <ProgressChart results={data.results} />
                )}

                {/* Complete Daily 50-Q SSC CGL Quiz & Live Exam Comparison Report */}
                <DailyQuizReportCard liveResults={data.results} />
              </div>
            )}

            {/* ============ TAB: MY WALLET & REDEEM ============ */}
            {activeTab === "wallet" && (
              <WalletTab
                defaultName={data.user.name}
                onBalanceChange={handleWalletBalanceChange}
              />
            )}

            {/* ============ TAB 5: MY PROFILE ============ */}
            {activeTab === "profile" && (
              <ProfileTab
                user={data.user}
                onUpdated={(updatedUser) =>
                  setData((prev) => (prev ? { ...prev, user: updatedUser } : prev))
                }
              />
            )}
          </main>
        </div>
      </div>

      {/* COMPLETE PROFILE GATE MODAL */}
      {profileGateOpen && data && (
        <ProfileGateModal
          user={data.user}
          targetExamTitle={
            pendingApplyExamId
              ? data.availableExams.find((e) => e.id === pendingApplyExamId)?.title ?? null
              : null
          }
          onClose={() => {
            setProfileGateOpen(false);
            setPendingApplyExamId(null);
          }}
          onSaved={(updatedUser) => {
            setData((prev) => (prev ? { ...prev, user: updatedUser } : prev));
            setProfileGateOpen(false);
            const examToApply = pendingApplyExamId;
            setPendingApplyExamId(null);
            if (examToApply) {
              handleApplyExam(examToApply, updatedUser);
            } else {
              setToast({
                type: "success",
                text: "Profile completed and saved! You can now apply for any exam.",
              });
            }
          }}
        />
      )}

      {/* UPI PAYMENT / RE-UPLOAD MODAL */}
      {uploadTarget && uploadTarget.payment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/70 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-[#0B1221]">
                  {uploadTarget.status === "REJECTED"
                    ? "Re-upload Payment Screenshot"
                    : "Complete UPI Payment & Upload Screenshot"}
                </h2>
                <p className="font-mono text-xs text-[#2B4EFF]">
                  Registration No.: {uploadTarget.regNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadTarget(null)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <UpiPaymentPanel
              registrationId={uploadTarget.id}
              regNo={uploadTarget.regNo}
              examTitle={uploadTarget.exam?.title ?? "Competitive Exam"}
              payment={uploadTarget.payment}
              rejectionReason={uploadTarget.rejectionReason}
              walletBalance={data.walletAvailableBalance ?? 0}
              walletTableReady={Boolean(data.walletTableReady)}
              onWalletUpdated={handleWalletBalanceChange}
              onAddBalanceToWallet={() => {
                setUploadTarget(null);
                navigateTab("wallet");
              }}
              onSuccess={(mode) => {
                const targetId = uploadTarget.id;
                setUploadTarget(null);
                // Instant optimistic state flip before silent background sync
                setData((prev) => {
                  if (!prev) return prev;
                  const nextStatus =
                    mode === "wallet" || mode === "promo"
                      ? ("APPROVED" as const)
                      : ("PENDING_APPROVAL" as const);
                  const nextRegs = prev.registrations.map((r) =>
                    r.id === targetId
                      ? {
                          ...r,
                          status: nextStatus,
                          paymentConfirmed: true,
                          rejectionReason: undefined,
                          ...(nextStatus === "APPROVED" ? { payment: null } : {}),
                        }
                      : r
                  );
                  return {
                    ...prev,
                    registrations: nextRegs,
                    approvedExams: nextRegs.filter((r) => r.status === "APPROVED" && r.exam),
                  };
                });
                setToast({
                  type: "success",
                  text:
                    mode === "wallet"
                      ? "Paid via Wallet! Your exam seat is confirmed instantly — no admin wait needed."
                      : mode === "promo"
                        ? "100% promo applied! Your exam seat is confirmed directly."
                        : "Submitted! Your status updated to Pending Verification.",
                });
                if (mode === "wallet" || mode === "promo") {
                  setAppliedFilter("APPROVED");
                }
                emitRefreshNotifications();
                loadDashboard(true, false);
                setActiveTab("applied");
              }}
              onUploadLater={() => {
                const savedRegNo = uploadTarget.regNo;
                const savedExamTitle = uploadTarget.exam?.title ?? "the exam";
                setUploadTarget(null);
                setAppliedFilter("ALL");
                navigateTab("applied");
                setToast({
                  type: "success",
                  text: `Successfully applied for ${savedExamTitle}! Your Registration No. is ${savedRegNo}. Upload your UPI payment screenshot anytime from Applied Exams.`,
                });
                loadDashboard(true);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          </div>
        </div>
      )}

      {/* CONFIRM REGISTRATION + OPTIONAL PROMO CODE MODAL */}
      {enrollTargetExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            {enrollSuccessInfo ? (
              <div className="py-2 text-center space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <div>
                  <h3 className="text-xl font-extrabold text-[#0B1221]">
                    Enrollment Confirmed!
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    You are directly enrolled in <strong>{enrollSuccessInfo.examTitle}</strong>. No
                    payment screenshot is required!
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5">
                  <span className="text-[11px] font-bold uppercase text-emerald-700">
                    Reg. No.:
                  </span>
                  <span className="font-mono text-sm font-extrabold text-[#0B1221]">
                    {enrollSuccessInfo.regNo}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEnrollTargetExam(null);
                    setEnrollSuccessInfo(null);
                    setEnrollPromoInput("");
                    setEnrollPromoApplied(null);
                    setEnrollPromoError(null);
                    setEnrollSubmitError(null);
                    navigateTab("applied");
                  }}
                  className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700"
                >
                  View My Confirmed Exam
                </button>
              </div>
            ) : (
            <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] font-extrabold text-[#2B4EFF]">
                  {enrollTargetExam.code}
                </p>
                <h3 className="mt-0.5 text-lg font-extrabold text-[#0B1221]">
                  Confirm Exam Registration
                </h3>
                <p className="text-xs text-slate-500">{enrollTargetExam.title}</p>
              </div>
              <button
                type="button"
                disabled={enrollingId === enrollTargetExam.id}
                onClick={() => {
                  setEnrollTargetExam(null);
                  setEnrollSubmitError(null);
                }}
                className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-600">Registration Fee</span>
                <span
                  className={
                    enrollPromoApplied
                      ? "font-mono text-slate-400 line-through"
                      : "font-mono text-base font-extrabold text-[#0B1221]"
                  }
                >
                  {enrollTargetExam.fee > 0 ? formatINR(enrollTargetExam.fee) : "FREE"}
                </span>
              </div>
              {enrollPromoApplied && (
                <>
                  <div className="flex items-center justify-between text-emerald-700 font-bold">
                    <span className="inline-flex items-center gap-1">
                      <Tag className="h-3.5 w-3.5" />
                      {enrollPromoApplied.code} ({enrollPromoApplied.discountPercent}% OFF)
                    </span>
                    <span className="font-mono">
                      −{formatINR(enrollPromoApplied.discountAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                    <span className="font-extrabold text-[#0B1221]">Amount Payable</span>
                    <span className="font-mono text-lg font-extrabold text-emerald-700">
                      {enrollPromoApplied.isFree
                        ? "FREE (₹0)"
                        : formatINR(enrollPromoApplied.finalFee)}
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Promo Code Input */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Have a Promo Code? <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={enrollPromoInput}
                  onChange={(e) => {
                    setEnrollPromoInput(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "")
                    );
                    setEnrollPromoApplied(null);
                    setEnrollPromoError(null);
                  }}
                  placeholder="Enter code (e.g. FREE100)"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-xs font-bold uppercase outline-none focus:border-[#2B4EFF]"
                />
                <button
                  type="button"
                  disabled={enrollPromoChecking || !enrollPromoInput.trim()}
                  onClick={handleValidateEnrollPromo}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {enrollPromoChecking && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Apply
                </button>
              </div>
              {enrollPromoError && (
                <p className="text-xs font-bold text-rose-600">{enrollPromoError}</p>
              )}
              {enrollPromoApplied?.isFree && (
                <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  100% discount applied! You&apos;ll be directly enrolled — no payment proof needed.
                </p>
              )}
            </div>

            {enrollSubmitError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{enrollSubmitError}</span>
              </div>
            )}

            {/* Pay via Wallet Option */}
            {(() => {
              const payable = enrollPromoApplied
                ? enrollPromoApplied.finalFee
                : enrollTargetExam.fee;
              if (payable <= 0 || !data.walletTableReady) return null;
              const bal = data.walletAvailableBalance ?? 0;
              const canPayWithWallet = bal >= payable;
              return (
                <div
                  className={`rounded-2xl border p-3.5 ${
                    canPayWithWallet
                      ? "border-emerald-300 bg-emerald-50/70"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-[#0B1221]">
                      <Wallet
                        className={`h-4 w-4 ${canPayWithWallet ? "text-emerald-600" : "text-slate-500"}`}
                      />
                      Wallet Balance
                    </span>
                    <span className="font-mono text-sm font-extrabold text-[#0B1221]">
                      {formatINR(bal)}
                    </span>
                  </div>
                  {canPayWithWallet ? (
                    <button
                      type="button"
                      disabled={enrollingId === enrollTargetExam.id}
                      onClick={() =>
                        submitEnrollWithPromo(
                          enrollTargetExam.id,
                          enrollPromoApplied?.code,
                          true
                        )
                      }
                      className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {enrollingId === enrollTargetExam.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Pay {formatINR(payable)} from Wallet &amp; Enroll Instantly
                    </button>
                  ) : bal > 0 ? (
                    <div className="mt-2.5 space-y-2">
                      <p className="text-[11px] text-slate-600">
                        Use <strong className="text-emerald-700">{formatINR(bal)}</strong> from your
                        wallet and pay only{" "}
                        <strong className="text-[#0B1221]">{formatINR(payable - bal)}</strong> via
                        UPI QR!
                      </p>
                      <button
                        type="button"
                        disabled={enrollingId === enrollTargetExam.id}
                        onClick={() =>
                          submitEnrollWithPromo(
                            enrollTargetExam.id,
                            enrollPromoApplied?.code,
                            false,
                            true
                          )
                        }
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {enrollingId === enrollTargetExam.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Wallet className="h-3.5 w-3.5" />
                        )}
                        Apply {formatINR(bal)} Wallet &amp; Pay {formatINR(payable - bal)} via QR
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-600">
                        Need <strong>{formatINR(payable - bal)}</strong> more to enroll via wallet.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEnrollTargetExam(null);
                          setEnrollSubmitError(null);
                          navigateTab("wallet");
                        }}
                        className="font-extrabold text-[#2B4EFF] hover:underline"
                      >
                        Add Balance →
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={enrollingId === enrollTargetExam.id}
                onClick={() => {
                  setEnrollTargetExam(null);
                  setEnrollSubmitError(null);
                }}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={enrollingId === enrollTargetExam.id}
                onClick={() =>
                  submitEnrollWithPromo(enrollTargetExam.id, enrollPromoApplied?.code, false)
                }
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold text-white shadow-sm disabled:opacity-60 ${
                  enrollPromoApplied?.isFree
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-[#2B4EFF] hover:bg-[#1E38CC]"
                }`}
              >
                {enrollingId === enrollTargetExam.id ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Enrolling...
                  </>
                ) : enrollPromoApplied?.isFree ? (
                  "Enroll Directly (Free)"
                ) : (
                  "Pay via UPI QR"
                )}
              </button>
            </div>
            </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone: "slate" | "emerald" | "blue" | "amber";
}) {
  const valueTone =
    tone === "emerald"
      ? "text-emerald-600"
      : tone === "blue"
        ? "text-[#2B4EFF]"
        : tone === "amber"
          ? "text-amber-600"
          : "text-[#0B1221]";

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
      <p className="truncate text-[11px] font-bold text-slate-500">{label}</p>
      <p
        className={`mt-1 truncate text-xl font-extrabold tracking-tight tabular-nums sm:text-2xl ${valueTone}`}
      >
        {value}
      </p>
    </div>
  );
}

export default function StudentDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] text-sm font-semibold text-slate-600">
          Loading student dashboard...
        </div>
      }
    >
      <StudentDashboardContent />
    </Suspense>
  );
}
