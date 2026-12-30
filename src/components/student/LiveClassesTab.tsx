"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  Bell,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Loader2,
  Lock,
  Megaphone,
  Radio,
  RefreshCw,
  Tag,
  Upload,
  Video,
  Wallet,
  X,
} from "lucide-react";
import { formatDateTime, formatINR } from "@/lib/format";
import { compressScreenshot } from "@/lib/image-compress";
import { DAY_SHORT_LABELS, formatTime12h } from "@/lib/live-class-format";
import { CourseResourcesModal } from "@/components/live/CourseResourcesModal";
import { CourseCurriculumModal } from "@/components/live/CourseCurriculumModal";
import { trackEvent } from "@/lib/analytics";
import type { Course, CourseEnrollment, LiveClass } from "@/lib/types";

interface PaymentData {
  upiPayeeName: string;
  amount: number;
  note: string;
  qrDataUrl: string;
}

interface CheckoutState {
  course: Course;
  enrollment: CourseEnrollment;
  payment: PaymentData | null;
  walletBalance: number;
}

export function LiveClassesTab() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyCourseId, setBusyCourseId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Enrollment Checkout Modal
  const [checkout, setCheckout] = useState<CheckoutState | null>(null);
  const [utr, setUtr] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [confirmedPaid, setConfirmedPaid] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [compressNote, setCompressNote] = useState<string | null>(null);
  const [promoInput, setPromoInput] = useState("");
  const [promoApplying, setPromoApplying] = useState(false);
  const [promoMsg, setPromoMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [resourcesCourse, setResourcesCourse] = useState<Course | null>(null);
  const [workspaceCourse, setWorkspaceCourse] = useState<Course | null>(null);
  const [notifPermission, setNotifPermission] = useState<string>("default");

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPermission(Notification.permission);
    }
  }, []);

  const loadData = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const [crsRes, cRes] = await Promise.all([
        fetch("/api/courses", { cache: "no-store" }),
        fetch("/api/live-classes", { cache: "no-store" }),
      ]);
      const crsJson = await crsRes.json().catch(() => ({}));
      const cJson = await cRes.json().catch(() => ({}));
      if (crsRes.ok) setCourses((crsJson.courses ?? []) as Course[]);
      if (cRes.ok) {
        setTableReady(cJson.tableReady !== false);
        setClasses((cJson.classes ?? []) as LiveClass[]);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") loadData(true);
    }, 25_000);
    return () => window.clearInterval(id);
  }, [loadData]);

  const startEnrollment = async (
    course: Course,
    opts?: { payWithWallet?: boolean; applyPartialWallet?: boolean; promoCode?: string }
  ) => {
    setBusyCourseId(course.id);
    setModalError(null);
    setToast(null);
    try {
      const res = await fetch(`/api/courses/${course.id}/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(opts ?? {}),
      });
      const text = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error("Unexpected response from server. Please retry.");
      }
      if (!res.ok) {
        const msg = String(json.error ?? "Enrollment failed.");
        if (checkout) setModalError(msg);
        else setToast({ type: "err", text: msg });
        return;
      }

      const enrollment = json.enrollment as CourseEnrollment;
      const payment = (json.payment as PaymentData | null) ?? null;
      const walletBalance = Number(json.walletAvailableBalance ?? 0);

      if (enrollment.status === "APPROVED") {
        trackEvent("course_enroll", { course_code: course.code, status: "approved" });
        setCheckout(null);
        setToast({
          type: "ok",
          text: `Enrolled successfully in "${course.title}"! You now have full live class access.`,
        });
        await loadData(true);
        return;
      }

      setUtr(enrollment.utrNumber ?? "");
      setFile(null);
      setConfirmedPaid(false);
      setCompressNote(null);
      setCheckout({ course, enrollment, payment, walletBalance });
      await loadData(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error.";
      if (checkout) setModalError(msg);
      else setToast({ type: "err", text: msg });
    } finally {
      setBusyCourseId(null);
    }
  };

  const payExistingWithWallet = async () => {
    if (!checkout) return;
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await fetch(
        `/api/courses/enrollments/${checkout.enrollment.id}/pay-wallet`,
        { method: "POST" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(json.error ?? "Wallet payment failed.");
        return;
      }
      setCheckout(null);
      setToast({
        type: "ok",
        text: `Paid via Wallet! You are now enrolled in "${checkout.course.title}".`,
      });
      await loadData(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileChange = async (picked: File | null) => {
    setFile(null);
    setCompressNote(null);
    if (!picked) return;
    if (picked.size > 500 * 1024) {
      setCompressNote("Compressing screenshot under 500 KB...");
      const res = await compressScreenshot(picked);
      setFile(res.file);
      setCompressNote(
        `Auto-compressed: ${Math.round(res.originalSize / 1024)} KB → ${Math.round(
          res.compressedSize / 1024
        )} KB`
      );
    } else {
      setFile(picked);
    }
  };

  const submitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkout) return;
    if (!confirmedPaid) {
      setModalError("Please check the box confirming you completed the UPI payment.");
      return;
    }
    if (!file) {
      setModalError("Please attach your UPI payment screenshot.");
      return;
    }
    setSubmitting(true);
    setModalError(null);
    try {
      const fd = new FormData();
      fd.append("paymentConfirmed", "true");
      fd.append("utrNumber", utr.trim());
      fd.append("screenshot", file);

      const res = await fetch(
        `/api/courses/enrollments/${checkout.enrollment.id}/proof`,
        { method: "POST", body: fd }
      );
      const text = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error("Server returned an unexpected response during upload.");
      }
      if (!res.ok) {
        setModalError(String(json.error ?? "Upload failed."));
        return;
      }
      setCheckout(null);
      setToast({
        type: "ok",
        text: `Payment proof uploaded for "${checkout.course.title}"! Admin will verify shortly.`,
      });
      await loadData(true);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Network error while uploading.");
    } finally {
      setSubmitting(false);
    }
  };

  const liveNow = classes.filter((c) => c.status === "LIVE");
  const upcoming = classes.filter((c) => c.status === "SCHEDULED");
  const startingSoon = upcoming.filter((c) => {
    const diff = new Date(c.scheduledAt).getTime() - Date.now();
    return diff > 0 && diff <= 15 * 60_000;
  });

  const enableBrowserAlerts = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await Notification.requestPermission().catch(() => "denied");
    setNotifPermission(perm);
    if (perm === "granted") {
      new Notification("Apex Scholar Arena", {
        body: "Live class reminders enabled! You'll be alerted before class starts.",
      });
    }
  };

  const getCourseAccess = (courseId?: string | null) => {
    if (!courseId) return { locked: false, course: undefined };
    const course = courses.find((c) => c.id === courseId);
    if (!course || course.fee <= 0) return { locked: false, course };
    return {
      locked: course.myEnrollment?.status !== "APPROVED",
      course,
    };
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-bold ${
            toast.type === "err"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-extrabold text-[#2B4EFF]">
            <Camera className="h-3.5 w-3.5" /> Courses &amp; Live Classrooms
          </span>
          <h2 className="mt-2 text-xl font-extrabold text-[#0B1221]">
            Daily Live Classes, Fees &amp; Enrollment
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Enroll directly in free batches or pay paid course fees via Wallet / UPI QR. Join from mobile or laptop with your camera.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/live/check"
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100"
          >
            <Camera className="h-3.5 w-3.5" /> Test Cam &amp; Mic
          </Link>
          {typeof window !== "undefined" && "Notification" in window && notifPermission !== "granted" && (
            <button
              type="button"
              onClick={enableBrowserAlerts}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              <Bell className="h-3.5 w-3.5" /> Class Alerts
            </button>
          )}
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* 15-Minute Pre-Class Reminder Banner */}
      {startingSoon.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 px-4 py-3 text-xs font-bold text-amber-900 shadow-sm">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 animate-bounce text-amber-600" />
            <span>
              Starting soon:{" "}
              <strong>{startingSoon[0]!.title}</strong> starts in{" "}
              {Math.max(
                1,
                Math.round(
                  (new Date(startingSoon[0]!.scheduledAt).getTime() - Date.now()) / 60_000
                )
              )}{" "}
              min!
            </span>
          </div>
          <Link
            href={`/live/${startingSoon[0]!.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-[11px] font-extrabold text-[#0B1221] hover:bg-amber-400"
          >
            <Camera className="h-3.5 w-3.5" /> Join Waiting Lobby
          </Link>
        </div>
      )}

      {!tableReady && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
          Live classes are being set up by the administrator and will appear here shortly.
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-[#2B4EFF]" />
          Loading courses &amp; live classes...
        </div>
      ) : (
        <div className="space-y-6">
          {/* LIVE RIGHT NOW */}
          {liveNow.length > 0 && (
            <section className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-red-600">
                <Radio className="h-4 w-4 animate-pulse" /> LIVE RIGHT NOW ({liveNow.length})
              </h3>
              <div className="grid gap-4 md:grid-cols-2">
                {liveNow.map((cls) => {
                  const access = getCourseAccess(cls.courseId);
                  return (
                    <div
                      key={cls.id}
                      className="rounded-3xl border-2 border-red-300 bg-gradient-to-br from-red-50/70 to-white p-5 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                            <Radio className="h-3 w-3 animate-pulse" /> LIVE NOW
                          </span>
                          {cls.courseCode && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#2B4EFF]">
                              {cls.courseCode}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-slate-500">
                          {cls.durationMinutes} min
                        </span>
                      </div>
                      <h4 className="mt-3 text-base font-extrabold text-[#0B1221]">{cls.title}</h4>
                      <p className="mt-0.5 text-xs font-semibold text-[#2B4EFF]">{cls.subject}</p>
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-600">
                        <GraduationCap className="h-3.5 w-3.5 text-slate-500" />
                        {cls.teacherName}
                      </p>
                      {cls.courseAnnouncement && (
                        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                          <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>{cls.courseAnnouncement}</span>
                        </div>
                      )}
                      {access.locked && access.course ? (
                        <button
                          type="button"
                          onClick={() => startEnrollment(access.course!)}
                          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-xs font-extrabold text-[#0B1221] hover:bg-amber-400"
                        >
                          <Lock className="h-4 w-4" /> Enroll ({formatINR(access.course.fee)}) to Join
                        </button>
                      ) : (
                        <Link
                          href={`/live/${cls.id}`}
                          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-red-700"
                        >
                          <Video className="h-4 w-4" /> Join Live Class with Camera
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ACTIVE COURSES & ENROLLMENT */}
          {courses.length > 0 && (
            <section className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1221]">
                <BookOpen className="h-4 w-4 text-[#2B4EFF]" /> Courses &amp; Enrollment ({courses.length})
              </h3>
              <div className="space-y-4">
                {courses.map((c) => {
                  const enr = c.myEnrollment;
                  const isFree = (c.fee ?? 0) <= 0;
                  const isApproved = enr?.status === "APPROVED";
                  const isPending = enr?.status === "PENDING_APPROVAL";
                  const isRejected = enr?.status === "REJECTED";
                  const isAwaiting = enr?.status === "AWAITING_SCREENSHOT";
                  const isLive = c.activeLiveClassStatus === "LIVE" && c.activeLiveClassId;

                  return (
                    <div
                      key={c.id}
                      className={`overflow-hidden rounded-3xl border bg-white shadow-sm md:flex md:items-stretch ${
                        isApproved
                          ? "border-emerald-200"
                          : isRejected
                            ? "border-rose-200"
                            : "border-slate-200"
                      }`}
                    >
                      {c.bannerImageUrl && (
                        <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#0B1221] md:aspect-auto md:min-h-[220px] md:w-72 lg:w-[340px]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={c.bannerImageUrl}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-xl"
                          />
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={c.bannerImageUrl}
                            alt={c.title}
                            className="relative z-10 h-full w-full object-contain p-2 drop-shadow-md"
                          />
                        </div>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 p-5">
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#2B4EFF]">
                                {c.code}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                  isFree
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-900"
                                }`}
                              >
                                {isFree ? "FREE" : `Fee: ${formatINR(c.fee)}`}
                              </span>
                              {isApproved && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                                  <CheckCircle2 className="h-3 w-3" /> ENROLLED
                                </span>
                              )}
                              {isPending && (
                                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-extrabold text-[#2B4EFF]">
                                  PENDING APPROVAL
                                </span>
                              )}
                              {isRejected && (
                                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                                  REJECTED
                                </span>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                              <Clock className="h-3 w-3" />
                              {c.dailyAutoStartEnabled
                                ? `Daily ${formatTime12h(c.dailyStartTime)} IST`
                                : `${c.durationMinutes} min`}
                            </span>
                          </div>

                          <div>
                            <h4 className="text-lg font-extrabold text-[#0B1221]">{c.title}</h4>
                            <p className="mt-0.5 text-xs font-semibold text-slate-500">
                              {c.subject} • Faculty: {c.teacherName || "Assigned Soon"}
                              {c.dailyAutoStartEnabled
                                ? ` • ${c.activeDays.map((d) => DAY_SHORT_LABELS[d]).join(", ")}`
                                : ""}
                            </p>
                          </div>

                          {c.announcement && (
                            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-900">
                              <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                              <p className="min-w-0 flex-1 line-clamp-2 text-xs font-semibold leading-relaxed">
                                {c.announcement}
                              </p>
                            </div>
                          )}

                          {isRejected && enr?.rejectionReason && (
                            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>Admin Note: {enr.rejectionReason}</span>
                            </div>
                          )}
                        </div>

                        {/* Bottom Aligned Action Row */}
                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                          {isApproved && (
                            <>
                              <button
                                type="button"
                                onClick={() => setWorkspaceCourse(c)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                              >
                                <BookOpen className="h-3.5 w-3.5" /> Syllabus &amp; Tasks
                              </button>
                              <button
                                type="button"
                                onClick={() => setResourcesCourse(c)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100"
                              >
                                <FileText className="h-3.5 w-3.5" /> Replays &amp; Notes
                              </button>
                              <Link
                                href={`/courses/${c.id}/certificate`}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                              >
                                <Award className="h-3.5 w-3.5" /> Certificate
                              </Link>
                            </>
                          )}
                          {isApproved ? (
                            isLive ? (
                              <Link
                                href={`/live/${c.activeLiveClassId}`}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-red-700 sm:w-auto"
                              >
                                <Video className="h-3.5 w-3.5" /> Join LIVE Session Now
                              </Link>
                            ) : (
                              <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 sm:w-auto">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Enrolled — Live class opens at scheduled time
                              </span>
                            )
                          ) : isPending ? (
                            <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-[#2B4EFF] sm:w-auto">
                              <Clock className="h-3.5 w-3.5" /> Under admin verification ({enr?.enrollmentNo})
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busyCourseId === c.id}
                              onClick={() => startEnrollment(c)}
                              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold text-white transition disabled:opacity-60 sm:w-auto ${
                                isRejected || isAwaiting
                                  ? "bg-amber-600 hover:bg-amber-700"
                                  : isFree
                                    ? "bg-emerald-600 hover:bg-emerald-700"
                                    : "bg-[#2B4EFF] hover:bg-[#1E38CC]"
                              }`}
                            >
                              {busyCourseId === c.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : isRejected ? (
                                <Upload className="h-3.5 w-3.5" />
                              ) : isFree ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <Wallet className="h-3.5 w-3.5" />
                              )}
                              {isRejected
                                ? "Re-upload Proof / Pay with Wallet"
                                : isAwaiting
                                  ? `Complete Payment (${formatINR(enr?.feeAmount ?? c.fee)})`
                                  : isFree
                                    ? "Enroll Free (Instant Access)"
                                    : `Enroll Now (${formatINR(c.fee)})`}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* SCHEDULED SESSIONS */}
          {upcoming.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-sm font-extrabold text-[#0B1221]">
                Scheduled Sessions ({upcoming.length})
              </h3>
              <div className="grid gap-4 md:grid-cols-2">
                {upcoming.map((cls) => {
                  const access = getCourseAccess(cls.courseId);
                  return (
                    <div
                      key={cls.id}
                      className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-[#2B4EFF]">
                          UPCOMING
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">{cls.roomCode}</span>
                      </div>
                      <h4 className="mt-3 text-base font-extrabold text-[#0B1221]">{cls.title}</h4>
                      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <GraduationCap className="h-3.5 w-3.5" /> {cls.teacherName}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" /> {formatDateTime(cls.scheduledAt)}
                        </span>
                      </div>
                      {access.locked && access.course ? (
                        <button
                          type="button"
                          onClick={() => startEnrollment(access.course!)}
                          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-extrabold text-white"
                        >
                          <Lock className="h-3.5 w-3.5" /> Enroll to Unlock Session
                        </button>
                      ) : (
                        <Link
                          href={`/live/${cls.id}`}
                          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#2B4EFF]/30 bg-indigo-50 px-4 py-2.5 text-xs font-extrabold text-[#2B4EFF]"
                        >
                          <Camera className="h-3.5 w-3.5" /> Enter Waiting Lobby
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* COURSE FEE CHECKOUT MODAL (Wallet + Split + UPI QR + Auto-Compressed Screenshot) */}
      {checkout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-[#0B1221]">
                  Complete Course Enrollment
                </h3>
                <p className="text-xs text-slate-500">
                  {checkout.course.title} •{" "}
                  <span className="font-mono font-bold text-[#2B4EFF]">
                    {checkout.enrollment.enrollmentNo}
                  </span>
                </p>
              </div>
              <button type="button" onClick={() => setCheckout(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            {/* Fee Breakdown */}
            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Course Fee</span>
                <span className="font-bold">{formatINR(checkout.enrollment.originalFee)}</span>
              </div>
              {(checkout.enrollment.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between font-bold text-emerald-700">
                  <span>Promo Discount {checkout.enrollment.promoCode ? `(${checkout.enrollment.promoCode})` : ""}</span>
                  <span>−{formatINR(checkout.enrollment.discountAmount ?? 0)}</span>
                </div>
              )}
              {checkout.enrollment.walletAmountUsed > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Wallet Applied</span>
                  <span>−{formatINR(checkout.enrollment.walletAmountUsed)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-extrabold text-[#0B1221]">
                <span>Amount Payable</span>
                <span className="text-[#2B4EFF]">{formatINR(checkout.enrollment.feeAmount)}</span>
              </div>
            </div>

            {/* Course Promo Code Input */}
            {!checkout.enrollment.promoCode && checkout.enrollment.feeAmount > 0 && (
              <div className="mt-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-3">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => {
                      setPromoInput(e.target.value.toUpperCase());
                      setPromoMsg(null);
                    }}
                    placeholder="Have a promo code?"
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-bold uppercase outline-none focus:border-[#2B4EFF]"
                  />
                  <button
                    type="button"
                    disabled={promoApplying || !promoInput.trim()}
                    onClick={async () => {
                      setPromoApplying(true);
                      setPromoMsg(null);
                      try {
                        const res = await fetch("/api/promo/validate-course", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            code: promoInput.trim(),
                            courseId: checkout.course.id,
                          }),
                        });
                        const json = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          setPromoMsg({ type: "err", text: json.error ?? "Invalid promo code." });
                          return;
                        }
                        setPromoMsg({
                          type: "ok",
                          text: `Applied ${json.code} (${json.discountPercent}% OFF)! Updating payable amount...`,
                        });
                        await startEnrollment(checkout.course, { promoCode: String(json.code) });
                      } finally {
                        setPromoApplying(false);
                      }
                    }}
                    className="shrink-0 rounded-xl bg-[#2B4EFF] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#1E38CC] disabled:opacity-60"
                  >
                    {promoApplying ? "..." : "Apply"}
                  </button>
                </div>
                {promoMsg && (
                  <p
                    className={`mt-1.5 text-[11px] font-bold ${
                      promoMsg.type === "ok" ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {promoMsg.text}
                  </p>
                )}
              </div>
            )}

            {/* Wallet Instant Checkout / Partial Split */}
            {checkout.walletBalance > 0 && checkout.enrollment.feeAmount > 0 && (
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-900">
                    Available Wallet: {formatINR(checkout.walletBalance)}
                  </span>
                  {checkout.walletBalance >= checkout.enrollment.feeAmount ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={payExistingWithWallet}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                    >
                      <Wallet className="h-3.5 w-3.5" /> Pay Full via Wallet
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyCourseId === checkout.course.id}
                      onClick={() =>
                        startEnrollment(checkout.course, { applyPartialWallet: true })
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700"
                    >
                      Apply {formatINR(checkout.walletBalance)}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Dynamic UPI QR Code + Screenshot Form */}
            {checkout.payment && (
              <form onSubmit={submitProof} className="mt-4 space-y-4">
                <div className="flex flex-col items-center rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
                  <p className="text-xs font-extrabold text-[#0B1221]">
                    Scan &amp; Pay {formatINR(checkout.payment.amount)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Payee: {checkout.payment.upiPayeeName}
                  </p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={checkout.payment.qrDataUrl}
                    alt="Course fee UPI QR"
                    className="mt-2 h-48 w-48 rounded-xl border border-slate-200 bg-white p-2"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    UTR / Transaction ID (Optional but recommended)
                  </label>
                  <input
                    type="text"
                    value={utr}
                    onChange={(e) => setUtr(e.target.value)}
                    placeholder="12-digit UPI Ref / UTR number"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Upload Payment Screenshot *
                  </label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs"
                  />
                  {compressNote && (
                    <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                      {compressNote}
                    </p>
                  )}
                </div>

                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={confirmedPaid}
                    onChange={(e) => setConfirmedPaid(e.target.checked)}
                    className="h-4 w-4 accent-[#2B4EFF]"
                  />
                  I confirm I have paid {formatINR(checkout.payment.amount)} via UPI.
                </label>

                {modalError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    {modalError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] py-3 text-xs font-extrabold text-white hover:bg-[#1E38CC] disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {submitting ? "Uploading Proof..." : "Submit Payment Proof"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      {/* Course Syllabus, Homework & Q&A Workspace */}
      {workspaceCourse && (
        <CourseCurriculumModal
          open={Boolean(workspaceCourse)}
          courseId={workspaceCourse.id}
          courseTitle={workspaceCourse.title}
          canManage={false}
          onClose={() => setWorkspaceCourse(null)}
        />
      )}

      {/* Course Recorded Replays & Daily PDF Notes Modal */}
      {resourcesCourse && (
        <CourseResourcesModal
          open={Boolean(resourcesCourse)}
          courseId={resourcesCourse.id}
          courseTitle={resourcesCourse.title}
          canManage={false}
          onClose={() => setResourcesCourse(null)}
        />
      )}
    </div>
  );
}
