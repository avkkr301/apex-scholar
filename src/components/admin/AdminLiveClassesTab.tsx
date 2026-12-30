"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  FileText,
  ImagePlus,
  KeyRound,
  Loader2,
  LogOut,
  Megaphone,
  Plus,
  Radio,
  RefreshCw,
  Square,
  Trash2,
  UserPlus,
  Users,
  Video,
  Wallet,
  X,
} from "lucide-react";
import type { AdminTeacherRow } from "@/app/api/admin/teachers/route";
import { formatDateTime, formatINR } from "@/lib/format";
import { compressScreenshot } from "@/lib/image-compress";
import { DAY_SHORT_LABELS, formatTime12h } from "@/lib/live-class-format";
import { EndClassConfirmModal } from "@/components/live/EndClassConfirmModal";
import { ConfirmDialog, type ConfirmDialogState } from "@/components/ConfirmDialog";
import { CourseResourcesModal } from "@/components/live/CourseResourcesModal";
import { AdminBroadcastCard } from "@/components/admin/AdminBroadcastCard";
import { AdminCourseAnalyticsPanel } from "@/components/admin/AdminCourseAnalyticsPanel";
import { CourseCurriculumModal } from "@/components/live/CourseCurriculumModal";
import type { Course, CourseEnrollment, CourseStatus, LiveClass } from "@/lib/types";

export function AdminLiveClassesTab() {
  const router = useRouter();
  const [teachers, setTeachers] = useState<AdminTeacherRow[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [enrollments, setEnrollments] = useState<CourseEnrollment[]>([]);
  const [scheduleRequests, setScheduleRequests] = useState<
    Array<{
      id: string;
      courseId: string;
      courseCode: string;
      courseTitle: string;
      currentDailyAutoStart: boolean;
      currentStartTime: string;
      currentDurationMinutes: number;
      currentActiveDays: number[];
      teacherName: string;
      requestedDailyAutoStart: boolean;
      requestedStartTime: string;
      requestedDurationMinutes: number;
      requestedActiveDays: number[];
      reason: string | null;
      status: "PENDING" | "APPROVED" | "REJECTED";
      createdAt: string;
    }>
  >([]);
  const [utrCounts, setUtrCounts] = useState<Record<string, number>>({});
  const [enrollFilter, setEnrollFilter] = useState<string>("ALL");
  const [viewProof, setViewProof] = useState<CourseEnrollment | null>(null);
  const [rejectEnroll, setRejectEnroll] = useState<CourseEnrollment | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [refundWalletOnReject, setRefundWalletOnReject] = useState(false);
  const [tableReady, setTableReady] = useState(true);
  const [coursesReady, setCoursesReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Create teacher modal (Admin-only)
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [creatingTeacher, setCreatingTeacher] = useState(false);
  const [teacherForm, setTeacherForm] = useState({
    name: "",
    email: "",
    mobile: "",
    password: "",
    subjectSpecialty: "",
    qualification: "",
    experienceYears: 0,
    bio: "",
  });

  // Reset password modal
  const [resetTeacher, setResetTeacher] = useState<AdminTeacherRow | null>(null);
  const [newPassword, setNewPassword] = useState("");

  // Course create / edit modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [savingCourse, setSavingCourse] = useState(false);
  const [courseModalError, setCourseModalError] = useState<string | null>(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [resourcesCourse, setResourcesCourse] = useState<Course | null>(null);
  const [workspaceCourse, setWorkspaceCourse] = useState<Course | null>(null);
  const [endTarget, setEndTarget] = useState<LiveClass | null>(null);
  const [endingClass, setEndingClass] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [courseForm, setCourseForm] = useState({
    title: "",
    code: "",
    subject: "SSC CGL Batch",
    description: "",
    announcement: "",
    teacherId: "",
    dailyAutoStartEnabled: true,
    dailyStartTime: "19:00",
    durationMinutes: 60,
    fee: 0,
    bannerImageUrl: "",
    startDate: "",
    registrationStartDate: "",
    registrationEndDate: "",
    activeDays: [1, 2, 3, 4, 5, 6] as number[],
    status: "ACTIVE" as CourseStatus,
    visibleToStudents: true,
  });

  // Course announcement modal
  const [annCourse, setAnnCourse] = useState<Course | null>(null);
  const [annForm, setAnnForm] = useState({ title: "", message: "", pinned: true });
  const [postingAnn, setPostingAnn] = useState(false);

  // Schedule single class modal
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [creatingClass, setCreatingClass] = useState(false);
  const [classForm, setClassForm] = useState({
    title: "",
    subject: "General Studies",
    courseId: "",
    teacherId: "",
    scheduledAt: "",
    durationMinutes: 60,
    startImmediately: true,
  });

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [tRes, crsRes, cRes, eRes, srRes] = await Promise.all([
        fetch("/api/admin/teachers", { cache: "no-store" }),
        fetch("/api/courses", { cache: "no-store" }),
        fetch("/api/live-classes", { cache: "no-store" }),
        fetch("/api/admin/course-enrollments", { cache: "no-store" }),
        fetch("/api/admin/schedule-requests", { cache: "no-store" }),
      ]);
      const tJson = await tRes.json().catch(() => ({}));
      const crsJson = await crsRes.json().catch(() => ({}));
      const cJson = await cRes.json().catch(() => ({}));
      const eJson = await eRes.json().catch(() => ({}));
      const srJson = await srRes.json().catch(() => ({}));

      if (tRes.ok) {
        const list = (tJson.teachers ?? []) as AdminTeacherRow[];
        setTeachers(list);
        if (list.length > 0) {
          setClassForm((f) => ({ ...f, teacherId: f.teacherId || list[0]!.id }));
        }
      }
      if (crsRes.ok) {
        setCoursesReady(crsJson.tableReady !== false);
        setCourses((crsJson.courses ?? []) as Course[]);
      }
      if (cRes.ok) {
        setTableReady(cJson.tableReady !== false);
        setClasses((cJson.classes ?? []) as LiveClass[]);
      }
      if (eRes.ok) {
        setEnrollments((eJson.enrollments ?? []) as CourseEnrollment[]);
        setUtrCounts((eJson.utrCounts ?? {}) as Record<string, number>);
      }
      if (srRes.ok && Array.isArray(srJson.requests)) {
        setScheduleRequests(srJson.requests);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const toIstDateTimeInput = (iso?: string | null): string => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    const hr = get("hour") === "24" ? "00" : get("hour");
    return `${get("year")}-${get("month")}-${get("day")}T${hr}:${get("minute")}`;
  };

  const openCreateCourse = () => {
    setEditingCourse(null);
    setCourseModalError(null);
    setCourseForm({
      title: "",
      code: "",
      subject: "SSC CGL Batch",
      description: "",
      announcement: "",
      teacherId: teachers[0]?.id ?? "",
      dailyAutoStartEnabled: true,
      dailyStartTime: "19:00",
      durationMinutes: 60,
      fee: 0,
      bannerImageUrl: "",
      startDate: "",
      registrationStartDate: "",
      registrationEndDate: "",
      activeDays: [1, 2, 3, 4, 5, 6],
      status: "ACTIVE",
      visibleToStudents: true,
    });
    setCourseModalOpen(true);
  };

  const openEditCourse = (c: Course) => {
    setEditingCourse(c);
    setCourseModalError(null);
    setCourseForm({
      title: c.title,
      code: c.code,
      subject: c.subject,
      description: c.description ?? "",
      announcement: c.announcement ?? "",
      teacherId: c.teacherId ?? "",
      dailyAutoStartEnabled: c.dailyAutoStartEnabled,
      dailyStartTime: (c.dailyStartTime || "19:00").slice(0, 5),
      durationMinutes: c.durationMinutes,
      fee: c.fee ?? 0,
      bannerImageUrl: c.bannerImageUrl ?? "",
      startDate: toIstDateTimeInput(c.startDate),
      registrationStartDate: toIstDateTimeInput(c.registrationStartDate),
      registrationEndDate: toIstDateTimeInput(c.registrationEndDate),
      activeDays: c.activeDays.length > 0 ? c.activeDays : [1, 2, 3, 4, 5, 6],
      status: c.status,
      visibleToStudents: c.visibleToStudents,
    });
    setCourseModalOpen(true);
  };

  const toggleDay = (d: number) => {
    setCourseForm((f) => {
      const has = f.activeDays.includes(d);
      const next = has ? f.activeDays.filter((x) => x !== d) : [...f.activeDays, d].sort();
      return { ...f, activeDays: next.length > 0 ? next : [d] };
    });
  };

  const saveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCourse(true);
    setCourseModalError(null);
    setToast(null);
    try {
      const url = editingCourse ? `/api/courses/${editingCourse.id}` : "/api/courses";
      const method = editingCourse ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: courseForm.title.trim(),
          code: courseForm.code.trim(),
          subject: courseForm.subject.trim(),
          description: courseForm.description.trim() || null,
          announcement: courseForm.announcement.trim() || null,
          teacherId: courseForm.teacherId || null,
          syncTeacherToActiveClasses: true,
          dailyAutoStartEnabled: courseForm.dailyAutoStartEnabled,
          dailyStartTime: (courseForm.dailyStartTime || "19:00").slice(0, 5),
          durationMinutes: Number(courseForm.durationMinutes) || 60,
          fee: Math.max(0, Number(courseForm.fee) || 0),
          bannerImageUrl: courseForm.bannerImageUrl.trim() || null,
          startDate: courseForm.startDate || null,
          registrationStartDate: courseForm.registrationStartDate || null,
          registrationEndDate: courseForm.registrationEndDate || null,
          activeDays: courseForm.activeDays,
          status: courseForm.status,
          visibleToStudents: courseForm.visibleToStudents,
        }),
      });
      const text = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(text);
      } catch {
        setCourseModalError("Server returned an unexpected response while saving the course.");
        return;
      }
      if (!res.ok) {
        const msg = String(json.error ?? "Failed to save course.");
        setCourseModalError(msg);
        setToast({ type: "err", text: msg });
        return;
      }
      setCourseModalOpen(false);
      setToast({
        type: "ok",
        text: json.warning
          ? String(json.warning)
          : editingCourse
            ? `Course "${courseForm.title}" updated!`
            : `Course "${courseForm.title}" created!`,
      });
      await loadData(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error while saving course.";
      setCourseModalError(msg);
    } finally {
      setSavingCourse(false);
    }
  };

  const reassignCourseTeacher = async (course: Course, newTeacherId: string) => {
    setBusyId(course.id);
    setToast(null);
    try {
      const res = await fetch(`/api/courses/${course.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: newTeacherId || null,
          syncTeacherToActiveClasses: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error ?? "Failed to change teacher." });
        return;
      }
      const name = teachers.find((t) => t.id === newTeacherId)?.name ?? "Unassigned";
      setToast({
        type: "ok",
        text: `Assigned "${name}" to "${course.title}" and active sessions!`,
      });
      await loadData(true);
    } finally {
      setBusyId(null);
    }
  };

  const toggleCourseAutoStart = async (course: Course) => {
    setBusyId(course.id);
    try {
      const res = await fetch(`/api/courses/${course.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dailyAutoStartEnabled: !course.dailyAutoStartEnabled,
        }),
      });
      if (res.ok) {
        setToast({
          type: "ok",
          text: !course.dailyAutoStartEnabled
            ? `Daily auto-start enabled (${formatTime12h(course.dailyStartTime)} IST) for ${course.title}.`
            : `Daily auto-start paused for ${course.title}.`,
        });
        await loadData(true);
      }
    } finally {
      setBusyId(null);
    }
  };

  const launchCourseNow = async (course: Course) => {
    setBusyId(course.id);
    setToast(null);
    try {
      const res = await fetch(`/api/courses/${course.id}/launch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error ?? "Failed to launch class." });
        return;
      }
      if (json.liveClass?.id) {
        router.push(`/live/${json.liveClass.id}`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const deleteCourse = (course: Course) => {
    setConfirmDialog({
      title: "Delete Course & Announcements?",
      message: `Are you sure you want to permanently delete "${course.title}" (${course.code}) and all of its announcements? This action cannot be undone.`,
      confirmLabel: "Delete Course",
      tone: "danger",
      onConfirm: async () => {
        setBusyId(course.id);
        try {
          const res = await fetch(`/api/courses/${course.id}`, { method: "DELETE" });
          if (res.ok) {
            setCourses((prev) => prev.filter((c) => c.id !== course.id));
            setToast({ type: "ok", text: `Deleted course "${course.title}".` });
          } else {
            const j = await res.json().catch(() => ({}));
            setToast({ type: "err", text: j.error ?? "Failed to delete course." });
          }
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const submitAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annCourse) return;
    setPostingAnn(true);
    setToast(null);
    try {
      const res = await fetch(`/api/courses/${annCourse.id}/announcements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(annForm),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error ?? "Failed to post announcement." });
        return;
      }
      setAnnCourse(null);
      setAnnForm({ title: "", message: "", pinned: true });
      setToast({ type: "ok", text: `Announcement posted to "${annCourse.title}"!` });
      await loadData(true);
    } finally {
      setPostingAnn(false);
    }
  };

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingTeacher(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(teacherForm),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error ?? "Failed to create teacher." });
        return;
      }
      setTeacherModalOpen(false);
      setTeacherForm({
        name: "",
        email: "",
        mobile: "",
        password: "",
        subjectSpecialty: "",
        qualification: "",
        experienceYears: 0,
        bio: "",
      });
      setToast({
        type: "ok",
        text: `Teacher account created for ${json.teacher.name}! They sign in at /login.`,
      });
      await loadData(true);
    } finally {
      setCreatingTeacher(false);
    }
  };

  const toggleTeacherActive = async (t: AdminTeacherRow) => {
    setBusyId(t.id);
    try {
      const res = await fetch(`/api/admin/teachers/${t.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !t.active }),
      });
      if (res.ok) {
        setTeachers((prev) =>
          prev.map((row) => (row.id === t.id ? { ...row, active: !t.active } : row))
        );
        setToast({
          type: "ok",
          text: !t.active ? `${t.name} enabled.` : `${t.name} disabled.`,
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const submitPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTeacher || newPassword.length < 6) return;
    setBusyId(resetTeacher.id);
    try {
      const res = await fetch(`/api/admin/teachers/${resetTeacher.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      if (res.ok) {
        setToast({ type: "ok", text: `Password updated for ${resetTeacher.name}.` });
        setResetTeacher(null);
        setNewPassword("");
      }
    } finally {
      setBusyId(null);
    }
  };

  const deleteTeacher = (t: AdminTeacherRow) => {
    setConfirmDialog({
      title: "Delete Teacher Account?",
      message: `Permanently delete faculty account "${t.name}" (${t.email})? They will immediately lose access to the Teacher Portal.`,
      confirmLabel: "Delete Teacher",
      tone: "danger",
      onConfirm: async () => {
        setBusyId(t.id);
        try {
          const res = await fetch(`/api/admin/teachers/${t.id}`, { method: "DELETE" });
          if (res.ok) {
            setTeachers((prev) => prev.filter((r) => r.id !== t.id));
            void loadData(true);
            setToast({ type: "ok", text: `Deleted teacher ${t.name}.` });
          } else {
            const j = await res.json().catch(() => ({}));
            setToast({ type: "err", text: j.error ?? "Failed to delete teacher." });
          }
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingClass(true);
    setToast(null);
    try {
      const res = await fetch("/api/live-classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...classForm,
          courseId: classForm.courseId || null,
          teacherId: classForm.teacherId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: json.error ?? "Failed to create class." });
        return;
      }
      setClassModalOpen(false);
      setClassForm((f) => ({ ...f, title: "", scheduledAt: "" }));
      setToast({ type: "ok", text: "Live class created!" });
      await loadData(true);
    } finally {
      setCreatingClass(false);
    }
  };

  const reassignClassTeacher = async (cls: LiveClass, teacherId: string) => {
    setBusyId(cls.id);
    try {
      const res = await fetch(`/api/live-classes/${cls.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacherId }),
      });
      if (res.ok) {
        const name = teachers.find((t) => t.id === teacherId)?.name ?? "Admin";
        setToast({ type: "ok", text: `Reassigned "${cls.title}" to ${name}.` });
        await loadData(true);
      }
    } finally {
      setBusyId(null);
    }
  };

  const updateClassStatus = async (cls: LiveClass, status: "LIVE" | "ENDED") => {
    const prevStatus = cls.status;
    // Instant optimistic update — zero blocking wait on 5 dashboard fetches!
    setClasses((prev) => prev.map((c) => (c.id === cls.id ? { ...c, status } : c)));
    if (cls.courseId) {
      setCourses((prev) =>
        prev.map((c) =>
          c.id === cls.courseId
            ? {
                ...c,
                activeLiveClassId: status === "LIVE" ? cls.id : null,
                activeLiveClassStatus: status === "LIVE" ? "LIVE" : null,
              }
            : c
        )
      );
    }
    setToast({
      type: "ok",
      text: status === "LIVE" ? `"${cls.title}" is now LIVE!` : `"${cls.title}" ended.`,
    });
    try {
      const res = await fetch(`/api/live-classes/${cls.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setClasses((prev) =>
          prev.map((c) => (c.id === cls.id ? { ...c, status: prevStatus } : c))
        );
        setToast({ type: "err", text: j.error ?? "Failed to update class status." });
        void loadData(true);
        return;
      }
      void loadData(true); // background sync
    } catch {
      setClasses((prev) =>
        prev.map((c) => (c.id === cls.id ? { ...c, status: prevStatus } : c))
      );
      setToast({ type: "err", text: "Network error while updating class status." });
    }
  };

  const deleteClass = (cls: LiveClass) => {
    setConfirmDialog({
      title: "Delete Live Class?",
      message: `Are you sure you want to permanently delete "${cls.title}" (${cls.roomCode})? Attendance records for this session will also be removed.`,
      confirmLabel: "Delete Live Class",
      tone: "danger",
      onConfirm: async () => {
        setBusyId(cls.id);
        try {
          const res = await fetch(`/api/live-classes/${cls.id}`, { method: "DELETE" });
          if (res.ok) {
            setClasses((prev) => prev.filter((c) => c.id !== cls.id));
            setToast({ type: "ok", text: `Deleted "${cls.title}".` });
            void loadData(true);
          } else {
            const j = await res.json().catch(() => ({}));
            setToast({ type: "err", text: j.error ?? "Failed to delete live class." });
          }
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const copyLink = (id: string) => {
    navigator.clipboard?.writeText(`${window.location.origin}/live/${id}`).catch(() => null);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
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

      {(!tableReady || !coursesReady) && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
          Please run the latest <strong>Courses, Daily Auto-Start &amp; Announcements</strong> SQL migration in Supabase SQL Editor to enable full course-based classrooms.
        </div>
      )}

      {/* Course & Teacher Control Tower + Revenue + Scorecard */}
      <AdminCourseAnalyticsPanel />

      {/* One-Click In-App Announcement Blast */}
      <AdminBroadcastCard courses={courses} />

      {/* Header Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-extrabold text-[#0B1221]">
            Courses, Teachers &amp; Live Classrooms
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Create courses with daily IST auto-start times, assign or change teachers anytime, post course announcements, and launch or stop live classes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => loadData(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setTeacherModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
          >
            <UserPlus className="h-3.5 w-3.5" /> Create Teacher
          </button>
          <button
            type="button"
            onClick={openCreateCourse}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-[#0B1221] hover:bg-amber-400"
          >
            <BookOpen className="h-3.5 w-3.5" /> New Course / Batch
          </button>
          <button
            type="button"
            onClick={() => setClassModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
          >
            <Plus className="h-3.5 w-3.5" /> Quick Live Class
          </button>
        </div>
      </div>

      {/* PENDING TEACHER SCHEDULE CHANGE REQUESTS */}
      {scheduleRequests.some((r) => r.status === "PENDING") && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-amber-950">
              <Clock className="h-4 w-4 text-amber-600" />
              Pending Schedule Change Requests (
              {scheduleRequests.filter((r) => r.status === "PENDING").length})
            </h3>
            <span className="text-[11px] font-semibold text-amber-800">
              Approving updates the course &amp; notifies all enrolled students automatically.
            </span>
          </div>
          <div className="space-y-2.5">
            {scheduleRequests
              .filter((r) => r.status === "PENDING")
              .map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#2B4EFF]">
                        {req.courseCode}
                      </span>
                      <p className="text-xs font-extrabold text-[#0B1221]">
                        {req.courseTitle}
                      </p>
                      <span className="text-[11px] text-slate-500">
                        by <strong>{req.teacherName}</strong>
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      <span className="line-through text-slate-400">
                        {req.currentDailyAutoStart
                          ? `${formatTime12h(req.currentStartTime)} IST • ${req.currentDurationMinutes}m • ${req.currentActiveDays.map((d) => DAY_SHORT_LABELS[d]).join(", ")}`
                          : `Manual • ${req.currentDurationMinutes}m`}
                      </span>
                      {" → "}
                      <strong className="text-emerald-700">
                        {req.requestedDailyAutoStart
                          ? `${formatTime12h(req.requestedStartTime)} IST • ${req.requestedDurationMinutes}m • ${req.requestedActiveDays.map((d) => DAY_SHORT_LABELS[d]).join(", ")}`
                          : `Manual • ${req.requestedDurationMinutes}m`}
                      </strong>
                    </p>
                    {req.reason && (
                      <p className="text-[11px] italic text-slate-500">
                        Reason: &ldquo;{req.reason}&rdquo;
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={async () => {
                        setBusyId(req.id);
                        try {
                          const res = await fetch(`/api/admin/schedule-requests/${req.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ status: "APPROVED" }),
                          });
                          const j = await res.json().catch(() => ({}));
                          if (!res.ok) {
                            setToast({ type: "err", text: j.error ?? "Approval failed." });
                            return;
                          }
                          setToast({
                            type: "ok",
                            text: `Approved! New schedule applied to "${req.courseTitle}" and all enrolled students notified.`,
                          });
                          await loadData(true);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" /> Approve &amp; Apply
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() =>
                        setConfirmDialog({
                          title: "Reject Schedule Change?",
                          message: `Decline the requested timing change for "${req.courseTitle}" by ${req.teacherName}.`,
                          confirmLabel: "Reject Request",
                          tone: "warning",
                          inputLabel: "Optional Note for Teacher",
                          inputPlaceholder: "e.g., Students prefer the current 7:00 PM IST slot.",
                          onConfirm: async (note) => {
                            setBusyId(req.id);
                            try {
                              const res = await fetch(`/api/admin/schedule-requests/${req.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ status: "REJECTED", adminNote: note }),
                              });
                              if (res.ok) {
                                setToast({
                                  type: "ok",
                                  text: `Rejected schedule change for "${req.courseTitle}".`,
                                });
                                void loadData(true);
                              }
                            } finally {
                              setBusyId(null);
                            }
                          },
                        })
                      }
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* COURSES & DAILY AUTO-START SECTION */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1221]">
            <BookOpen className="h-4 w-4 text-[#2B4EFF]" /> Course-Based Classrooms ({courses.length})
          </h3>
        </div>

        {courses.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-bold text-[#0B1221]">No courses created yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Create a course/batch, assign a teacher, set a daily auto-start time (IST), and post announcements.
            </p>
            <button
              type="button"
              onClick={openCreateCourse}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Create First Course
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {courses.map((c) => {
              const isLive = c.activeLiveClassStatus === "LIVE";
              return (
                <div
                  key={c.id}
                  className={`overflow-hidden rounded-2xl border shadow-sm lg:flex lg:items-stretch ${
                    isLive
                      ? "border-red-300 bg-red-50/20 ring-1 ring-red-200"
                      : "border-slate-200 bg-slate-50/40"
                  }`}
                >
                  {c.bannerImageUrl && (
                    <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#0B1221] lg:aspect-auto lg:min-h-[220px] lg:w-[320px] xl:w-[360px]">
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

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-4 sm:p-5">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#2B4EFF]">
                          {c.code}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            (c.fee ?? 0) > 0
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {(c.fee ?? 0) > 0 ? formatINR(c.fee) : "FREE"}
                        </span>
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-[#2B4EFF]">
                          {c.enrollmentCount ?? 0} enrolled
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            isLive
                              ? "bg-red-600 text-white"
                              : c.status === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {isLive ? "LIVE NOW" : c.status}
                        </span>
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => toggleCourseAutoStart(c)}
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold transition ${
                            c.dailyAutoStartEnabled
                              ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                              : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                          }`}
                          title="Click to toggle daily auto-start"
                        >
                          {c.dailyAutoStartEnabled
                            ? `Auto-Start: ${formatTime12h(c.dailyStartTime)} IST`
                            : "Auto-Start OFF"}
                        </button>
                      </div>

                      <div>
                        <h4 className="text-lg font-extrabold text-[#0B1221]">{c.title}</h4>
                        <p className="text-xs font-semibold text-slate-500">
                          {c.subject} • {c.durationMinutes} min •{" "}
                          {c.activeDays.map((d) => DAY_SHORT_LABELS[d]).join(", ")}
                        </p>
                      </div>

                      {/* Pinned Announcement */}
                      {c.announcement && (
                        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-900">
                          <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <p className="min-w-0 flex-1 line-clamp-2 text-[11px] font-semibold leading-relaxed">
                            {c.announcement}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Bottom Aligned Row: Teacher Assignment + Action Buttons */}
                    <div className="flex flex-col gap-2.5 border-t border-slate-200/70 pt-3 xl:flex-row xl:items-center xl:justify-between">
                      <div className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 xl:min-w-[300px]">
                        <span className="shrink-0 text-[10px] font-extrabold uppercase text-slate-500">
                          Teacher:
                        </span>
                        <select
                          value={c.teacherId ?? ""}
                          disabled={busyId === c.id}
                          onChange={(e) => reassignCourseTeacher(c, e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-bold text-[#0B1221] outline-none focus:border-[#2B4EFF]"
                        >
                          <option value="">Unassigned</option>
                          {teachers.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} {t.subjectSpecialty ? `(${t.subjectSpecialty})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => launchCourseNow(c)}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white transition ${
                            isLive
                              ? "bg-red-600 hover:bg-red-700"
                              : "bg-[#2B4EFF] hover:bg-[#1E38CC]"
                          }`}
                        >
                          <Video className="h-3.5 w-3.5" />
                          {isLive ? "Enter Live Class" : "Launch Course Class"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAnnCourse(c);
                            setAnnForm({ title: "", message: "", pinned: true });
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
                          title="Post course announcement"
                        >
                          <Megaphone className="h-3.5 w-3.5" /> Announce
                        </button>
                        <button
                          type="button"
                          onClick={() => setWorkspaceCourse(c)}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                          title="Syllabus, homework & Q&A doubts"
                        >
                          <BookOpen className="h-3.5 w-3.5" /> LMS
                        </button>
                        <button
                          type="button"
                          onClick={() => setResourcesCourse(c)}
                          className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100"
                          title="Manage recorded replays & PDF notes"
                        >
                          <FileText className="h-3.5 w-3.5" /> Replays
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditCourse(c)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          title="Edit course & auto-start time"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => deleteCourse(c)}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-rose-600 hover:bg-rose-100"
                          title="Delete course"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ALL LIVE CLASS SESSIONS */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0B1221]">
          <Video className="h-4 w-4 text-[#2B4EFF]" /> Active &amp; Scheduled Live Sessions ({classes.length})
        </h3>
        {classes.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No live sessions yet.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {classes.map((cls) => (
              <div
                key={cls.id}
                className={`rounded-2xl border p-4 ${
                  cls.status === "LIVE"
                    ? "border-red-300 bg-red-50/30"
                    : "border-slate-200 bg-slate-50/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        cls.status === "LIVE"
                          ? "bg-red-100 text-red-700"
                          : cls.status === "ENDED"
                            ? "bg-slate-200 text-slate-600"
                            : "bg-indigo-100 text-[#2B4EFF]"
                      }`}
                    >
                      <Radio className={`h-3 w-3 ${cls.status === "LIVE" ? "animate-pulse" : ""}`} />
                      {cls.status}
                    </span>
                    {cls.autoStarted && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800">
                        AUTO
                      </span>
                    )}
                    {cls.courseCode && (
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#2B4EFF]">
                        {cls.courseCode}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">{cls.roomCode}</span>
                </div>
                <p className="mt-2 text-sm font-extrabold text-[#0B1221]">{cls.title}</p>
                <p className="text-[11px] font-semibold text-slate-500">
                  {cls.subject} • <Calendar className="inline h-3 w-3" /> {formatDateTime(cls.scheduledAt)}
                </p>

                {/* Inline Reassign Teacher on Session */}
                <div className="mt-2 flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-500">Teacher:</span>
                  <select
                    value={cls.teacherId}
                    disabled={busyId === cls.id}
                    onChange={(e) => reassignClassTeacher(cls, e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-[#0B1221] outline-none"
                  >
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                    {!teachers.some((t) => t.id === cls.teacherId) && (
                      <option value={cls.teacherId}>{cls.teacherName ?? "Current Host"}</option>
                    )}
                  </select>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Link
                    href={`/live/${cls.id}`}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#2B4EFF] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#1E38CC]"
                  >
                    <Video className="h-3 w-3" /> Open Room
                  </Link>
                  {cls.status !== "LIVE" ? (
                    <button
                      type="button"
                      disabled={busyId === cls.id}
                      onClick={() => updateClassStatus(cls, "LIVE")}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                    >
                      Start
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === cls.id}
                      onClick={() => setEndTarget(cls)}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-red-700"
                    >
                      <Square className="h-2.5 w-2.5" /> Stop
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => copyLink(cls.id)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-700"
                  >
                    {copiedId === cls.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteClass(cls)}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* COURSE ENROLLMENTS & FEE VERIFICATION QUEUE */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1221]">
            <Wallet className="h-4 w-4 text-emerald-600" /> Course Enrollments &amp; Fee Verifications ({enrollments.length})
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {["ALL", "PENDING_APPROVAL", "APPROVED", "REJECTED"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setEnrollFilter(st)}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold ${
                  enrollFilter === st
                    ? "bg-[#2B4EFF] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {st === "PENDING_APPROVAL" ? "Pending Proof" : st}
              </button>
            ))}
          </div>
        </div>

        {enrollments.filter((e) => enrollFilter === "ALL" || e.status === enrollFilter).length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No matching course enrollments yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Ref / Date</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Course &amp; Payment Breakdown</th>
                  <th className="px-4 py-3">UTR / Proof</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enrollments
                  .filter((e) => enrollFilter === "ALL" || e.status === enrollFilter)
                  .map((e) => {
                    const utrKey = e.utrNumber?.trim().toUpperCase() ?? "";
                    const dupCount =
                      utrKey && !utrKey.startsWith("WALLET-") && !utrKey.startsWith("FREE-")
                        ? utrCounts[utrKey] ?? 0
                        : 0;
                    return (
                      <tr key={e.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 align-top">
                          <p className="font-mono font-extrabold text-[#2B4EFF]">{e.enrollmentNo}</p>
                          <p className="text-[10px] text-slate-400">{formatDateTime(e.createdAt)}</p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <p className="font-bold text-[#0B1221]">{e.studentName}</p>
                          <p className="text-[10px] text-slate-500">
                            {e.studentEmail} • {e.studentMobile}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <p className="font-bold text-[#0B1221]">{e.courseTitle}</p>
                          <p className="text-[11px] font-semibold text-slate-700">
                            Fee: {formatINR(e.originalFee)}
                            {e.walletAmountUsed > 0 && (
                              <span className="ml-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                Wallet: {formatINR(e.walletAmountUsed)}
                              </span>
                            )}
                            {e.feeAmount > 0 && (
                              <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                                UPI: {formatINR(e.feeAmount)}
                              </span>
                            )}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          {e.utrNumber && (
                            <p className="font-mono text-[11px] font-bold text-slate-700">
                              {e.utrNumber}
                            </p>
                          )}
                          {dupCount > 1 && (
                            <p className="mt-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                              ⚠ UTR reused {dupCount}×
                            </p>
                          )}
                          {e.screenshotFilename && (
                            <button
                              type="button"
                              onClick={() => setViewProof(e)}
                              className="mt-1 inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-[#2B4EFF]"
                            >
                              <Eye className="h-3 w-3" /> View Screenshot
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              e.status === "APPROVED"
                                ? "bg-emerald-100 text-emerald-700"
                                : e.status === "PENDING_APPROVAL"
                                  ? "bg-indigo-100 text-[#2B4EFF]"
                                  : e.status === "REJECTED"
                                    ? "bg-rose-100 text-rose-700"
                                    : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {e.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-top text-right">
                          <div className="inline-flex gap-1.5">
                            {e.status !== "APPROVED" && (
                              <button
                                type="button"
                                disabled={busyId === e.id}
                                onClick={async () => {
                                  setBusyId(e.id);
                                  try {
                                    const res = await fetch(`/api/admin/course-enrollments/${e.id}`, {
                                      method: "PATCH",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ status: "APPROVED" }),
                                    });
                                    if (res.ok) {
                                      setToast({ type: "ok", text: `Approved ${e.studentName} for ${e.courseTitle}!` });
                                      await loadData(true);
                                    }
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                              >
                                Approve
                              </button>
                            )}
                            {e.status !== "REJECTED" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectEnroll(e);
                                  setRejectReason("");
                                  setRefundWalletOnReject(false);
                                }}
                                className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* TEACHERS TABLE */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0B1221]">
          <Users className="h-4 w-4 text-[#2B4EFF]" /> Teacher Accounts ({teachers.length})
        </h3>

        {teachers.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No teachers added yet. Click &ldquo;Create Teacher&rdquo; above to add faculty.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[660px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Teacher</th>
                  <th className="px-4 py-3">Subject &amp; Qualification</th>
                  <th className="px-4 py-3">Classes</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-extrabold text-[#0B1221]">{t.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {t.email}
                        {t.mobile ? ` • ${t.mobile}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800">
                        {t.subjectSpecialty || "—"}
                      </p>
                      <p className="text-[11px] text-slate-500">{t.qualification || "—"}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <span className="font-bold text-[#0B1221]">{t.totalClasses} total</span>
                      {t.liveClasses > 0 && (
                        <span className="ml-1.5 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                          {t.liveClasses} LIVE
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          t.active
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {t.active ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTeacher(t);
                            setNewPassword("");
                          }}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700"
                          title="Reset Password"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => toggleTeacherActive(t)}
                          className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-800"
                          title={t.active ? "Disable" : "Enable"}
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => deleteTeacher(t)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-700"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE / EDIT COURSE MODAL */}
      {courseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveCourse}
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#0B1221]">
                {editingCourse ? "Edit Course & Daily Auto-Start" : "Create New Course / Batch"}
              </h3>
              <button type="button" onClick={() => setCourseModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">Course Title *</label>
                <input
                  type="text"
                  required
                  value={courseForm.title}
                  onChange={(e) => setCourseForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. SSC CGL Complete Foundation Batch 2027"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Subject *</label>
                <input
                  type="text"
                  required
                  value={courseForm.subject}
                  onChange={(e) => setCourseForm((f) => ({ ...f, subject: e.target.value }))}
                  placeholder="Reasoning / GK / Maths"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Assign Teacher</label>
                <select
                  value={courseForm.teacherId}
                  onChange={(e) => setCourseForm((f) => ({ ...f, teacherId: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                >
                  <option value="">Unassigned</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.subjectSpecialty || "Faculty"})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Course Code</label>
                <input
                  type="text"
                  value={courseForm.code}
                  disabled={Boolean(editingCourse)}
                  onChange={(e) => setCourseForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="Auto-generated if empty"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF] disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Course Fee (₹, 0 = Free)</label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={courseForm.fee}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, fee: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Status</label>
                <select
                  value={courseForm.status}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, status: e.target.value as CourseStatus }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="UPCOMING">UPCOMING</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
              </div>

              {/* Landing Page Dates: Reg Start, Reg End, Course Start */}
              <div className="sm:col-span-2 grid gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-indigo-900">
                    Reg. Start Date
                  </label>
                  <input
                    type="datetime-local"
                    value={courseForm.registrationStartDate}
                    onChange={(e) =>
                      setCourseForm((f) => ({ ...f, registrationStartDate: e.target.value }))
                    }
                    className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-indigo-900">
                    Reg. End Date
                  </label>
                  <input
                    type="datetime-local"
                    value={courseForm.registrationEndDate}
                    onChange={(e) =>
                      setCourseForm((f) => ({ ...f, registrationEndDate: e.target.value }))
                    }
                    className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-indigo-900">
                    Course Start Date
                  </label>
                  <input
                    type="datetime-local"
                    value={courseForm.startDate}
                    onChange={(e) =>
                      setCourseForm((f) => ({ ...f, startDate: e.target.value }))
                    }
                    className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 text-xs font-semibold outline-none"
                  />
                </div>
              </div>

              {/* Daily Auto-Start Box */}
              <div className="sm:col-span-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-extrabold text-amber-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-amber-600" />
                    Enable Daily Auto-Start Live Class (IST)
                  </span>
                  <input
                    type="checkbox"
                    checked={courseForm.dailyAutoStartEnabled}
                    onChange={(e) =>
                      setCourseForm((f) => ({
                        ...f,
                        dailyAutoStartEnabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-amber-600"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-amber-900">
                      Daily Start Time (IST)
                    </label>
                    <input
                      type="time"
                      value={courseForm.dailyStartTime}
                      onChange={(e) =>
                        setCourseForm((f) => ({ ...f, dailyStartTime: e.target.value }))
                      }
                      className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-amber-900">
                      Duration (Minutes)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={360}
                      value={courseForm.durationMinutes}
                      onChange={(e) =>
                        setCourseForm((f) => ({
                          ...f,
                          durationMinutes: Number(e.target.value) || 60,
                        }))
                      }
                      className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-bold outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-bold text-amber-900">
                    Active Days
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {DAY_SHORT_LABELS.map((label, idx) => {
                      const active = courseForm.activeDays.includes(idx);
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => toggleDay(idx)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                            active
                              ? "bg-amber-600 text-white"
                              : "border border-amber-300 bg-white text-amber-800"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-[10px] text-amber-800">
                  Classes launch automatically every selected day at {formatTime12h(courseForm.dailyStartTime)} IST. Teachers can click <strong>Stop / End Class</strong> anytime and it will NOT auto-restart that day.
                </p>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Course Banner Image (Optional)
                </label>
                <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  {courseForm.bannerImageUrl && (
                    <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={courseForm.bannerImageUrl}
                        alt="Course banner preview"
                        className="aspect-[16/6] w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setCourseForm((f) => ({ ...f, bannerImageUrl: "" }))}
                        className="absolute top-2 right-2 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-bold text-white hover:bg-black"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B1221] px-3 py-2 text-[11px] font-bold text-white hover:bg-slate-800">
                      {uploadingBanner ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" />
                      )}
                      {uploadingBanner ? "Uploading..." : "Upload Banner"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        disabled={uploadingBanner}
                        onChange={async (e) => {
                          const picked = e.target.files?.[0];
                          e.target.value = "";
                          if (!picked) return;
                          setUploadingBanner(true);
                          setToast(null);
                          try {
                            const { file } = await compressScreenshot(picked, 1600, 0.85, 800 * 1024);
                            const fd = new FormData();
                            fd.append("file", file);
                            const res = await fetch("/api/admin/courses/banner", {
                              method: "POST",
                              body: fd,
                            });
                            const json = await res.json().catch(() => ({}));
                            if (!res.ok || !json.url) {
                              setToast({ type: "err", text: json.error ?? "Banner upload failed." });
                              return;
                            }
                            setCourseForm((f) => ({ ...f, bannerImageUrl: String(json.url) }));
                          } catch {
                            setToast({ type: "err", text: "Network error uploading banner." });
                          } finally {
                            setUploadingBanner(false);
                          }
                        }}
                      />
                    </label>
                    <input
                      type="text"
                      value={courseForm.bannerImageUrl}
                      onChange={(e) =>
                        setCourseForm((f) => ({ ...f, bannerImageUrl: e.target.value }))
                      }
                      placeholder="Or paste banner image URL (https://...)"
                      className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                    />
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Pinned Course Announcement
                </label>
                <textarea
                  rows={2}
                  value={courseForm.announcement}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, announcement: e.target.value }))
                  }
                  placeholder="Shown to students inside Live Classes & as a live classroom banner..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={courseForm.description}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, description: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
                />
              </div>

              <label className="sm:col-span-2 flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={courseForm.visibleToStudents}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, visibleToStudents: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#2B4EFF]"
                />
                Visible to students on dashboard
              </label>
            </div>

            {courseModalError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                {courseModalError}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCourseModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCourse}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC] disabled:opacity-60"
              >
                {savingCourse && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editingCourse ? "Update Course" : "Create Course"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* POST ANNOUNCEMENT MODAL */}
      {annCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={submitAnnouncement}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0B1221]">
                <Megaphone className="h-4 w-4 text-amber-600" /> Post Course Announcement
              </h3>
              <button type="button" onClick={() => setAnnCourse(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">Course: {annCourse.title}</p>
            <div className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={annForm.title}
                onChange={(e) => setAnnForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Announcement Title"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
              />
              <textarea
                rows={3}
                required
                value={annForm.message}
                onChange={(e) => setAnnForm((f) => ({ ...f, message: e.target.value }))}
                placeholder="Write homework, notes, schedule change or notice..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
              />
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={annForm.pinned}
                  onChange={(e) => setAnnForm((f) => ({ ...f, pinned: e.target.checked }))}
                  className="h-4 w-4 accent-amber-500"
                />
                Pin as top banner inside Live Classroom
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAnnCourse(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={postingAnn}
                className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-[#0B1221] hover:bg-amber-400"
              >
                {postingAnn ? "Posting..." : "Post Announcement"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE TEACHER MODAL */}
      {teacherModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateTeacher}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#0B1221]">
                Create Teacher Account (Admin Only)
              </h3>
              <button type="button" onClick={() => setTeacherModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">Full Name *</label>
                <input
                  type="text"
                  required
                  value={teacherForm.name}
                  onChange={(e) => setTeacherForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Email *</label>
                <input
                  type="email"
                  required
                  value={teacherForm.email}
                  onChange={(e) => setTeacherForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Mobile <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="tel"
                  value={teacherForm.mobile}
                  onChange={(e) =>
                    setTeacherForm((f) => ({
                      ...f,
                      mobile: e.target.value.replace(/\D/g, "").slice(0, 10),
                    }))
                  }
                  placeholder="Optional 10-digit number"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">Initial Password *</label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={teacherForm.password}
                  onChange={(e) => setTeacherForm((f) => ({ ...f, password: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Subject Specialty</label>
                <input
                  type="text"
                  value={teacherForm.subjectSpecialty}
                  onChange={(e) =>
                    setTeacherForm((f) => ({ ...f, subjectSpecialty: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Qualification</label>
                <input
                  type="text"
                  value={teacherForm.qualification}
                  onChange={(e) =>
                    setTeacherForm((f) => ({ ...f, qualification: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTeacherModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingTeacher}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
              >
                {creatingTeacher ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Create Teacher
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QUICK LIVE CLASS MODAL */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateClass}
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#0B1221]">Launch / Schedule Live Class</h3>
              <button type="button" onClick={() => setClassModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Title *</label>
                <input
                  type="text"
                  required
                  value={classForm.title}
                  onChange={(e) => setClassForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Link Course</label>
                  <select
                    value={classForm.courseId}
                    onChange={(e) => setClassForm((f) => ({ ...f, courseId: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                  >
                    <option value="">Standalone Class</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Assign Teacher</label>
                  <select
                    value={classForm.teacherId}
                    onChange={(e) => setClassForm((f) => ({ ...f, teacherId: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                  >
                    <option value="">Admin (Me)</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Subject *</label>
                  <input
                    type="text"
                    required
                    value={classForm.subject}
                    onChange={(e) => setClassForm((f) => ({ ...f, subject: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Duration (min)</label>
                  <input
                    type="number"
                    min={10}
                    max={360}
                    value={classForm.durationMinutes}
                    onChange={(e) =>
                      setClassForm((f) => ({
                        ...f,
                        durationMinutes: Number(e.target.value) || 60,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                <input
                  type="checkbox"
                  checked={classForm.startImmediately}
                  onChange={(e) =>
                    setClassForm((f) => ({ ...f, startImmediately: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
                Start LIVE immediately
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingClass}
                className="rounded-xl bg-[#2B4EFF] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
              >
                {creatingClass ? "Saving..." : "Save Class"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {resetTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={submitPasswordReset}
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h3 className="text-base font-extrabold text-[#0B1221]">
              Reset Password — {resetTeacher.name}
            </h3>
            <input
              type="text"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 6 chars)"
              className="mt-4 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTeacher(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === resetTeacher.id}
                className="rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white"
              >
                Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* COURSE PROOF LIGHTBOX */}
      {viewProof && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0B1221]">
                Payment Proof — {viewProof.enrollmentNo}
              </h3>
              <button type="button" onClick={() => setViewProof(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {viewProof.studentName} • Verify UPI: <strong>{formatINR(viewProof.feeAmount)}</strong>
              {viewProof.walletAmountUsed > 0 ? ` (Wallet used: ${formatINR(viewProof.walletAmountUsed)})` : ""}
            </p>
            {viewProof.screenshotFilename && (
              <div className="mt-4 flex justify-center rounded-2xl border border-slate-200 bg-slate-100 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/uploads/${viewProof.screenshotFilename}`}
                  alt="Course payment proof"
                  className="max-h-[60vh] rounded-xl object-contain"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* REJECT COURSE ENROLLMENT MODAL */}
      {rejectEnroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#0B1221]">
              Reject Enrollment — {rejectEnroll.enrollmentNo}
            </h3>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason shown to student (e.g. blurry screenshot, UTR mismatch)..."
              className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-xs outline-none focus:border-rose-500"
            />
            {rejectEnroll.walletAmountUsed > 0 && (
              <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                <input
                  type="checkbox"
                  checked={refundWalletOnReject}
                  onChange={(e) => setRefundWalletOnReject(e.target.checked)}
                  className="h-4 w-4 accent-amber-600"
                />
                Refund {formatINR(rejectEnroll.walletAmountUsed)} back to student&apos;s wallet
              </label>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectEnroll(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rejectEnroll.id}
                onClick={async () => {
                  setBusyId(rejectEnroll.id);
                  try {
                    const res = await fetch(`/api/admin/course-enrollments/${rejectEnroll.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        status: "REJECTED",
                        rejectionReason: rejectReason.trim(),
                        refundWallet: refundWalletOnReject,
                      }),
                    });
                    if (res.ok) {
                      setRejectEnroll(null);
                      setToast({ type: "ok", text: "Enrollment rejected & screenshot cleaned up." });
                      await loadData(true);
                    }
                  } finally {
                    setBusyId(null);
                  }
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Reusable End Live Class Confirmation Modal */}
      <EndClassConfirmModal
        open={Boolean(endTarget)}
        title={endTarget?.title ?? ""}
        roomCode={endTarget?.roomCode}
        loading={endingClass}
        onCancel={() => {
          if (!endingClass) setEndTarget(null);
        }}
        onConfirm={async () => {
          if (!endTarget) return;
          setEndingClass(true);
          try {
            await updateClassStatus(endTarget, "ENDED");
          } finally {
            setEndingClass(false);
            setEndTarget(null);
          }
        }}
      />

      {/* Professional Confirmation Dialog (replaces browser alert/confirm/prompt) */}
      <ConfirmDialog
        dialog={confirmDialog}
        onClose={() => setConfirmDialog(null)}
      />

      {/* Course Syllabus, Homework & Q&A Workspace */}
      {workspaceCourse && (
        <CourseCurriculumModal
          open={Boolean(workspaceCourse)}
          courseId={workspaceCourse.id}
          courseTitle={workspaceCourse.title}
          canManage={true}
          onClose={() => setWorkspaceCourse(null)}
        />
      )}

      {/* Course Replays & Daily PDF Notes Manager */}
      {resourcesCourse && (
        <CourseResourcesModal
          open={Boolean(resourcesCourse)}
          courseId={resourcesCourse.id}
          courseTitle={resourcesCourse.title}
          canManage={true}
          onClose={() => setResourcesCourse(null)}
        />
      )}
    </div>
  );
}
