"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  GraduationCap,
  Loader2,
  LogOut,
  Megaphone,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Search,
  Square,
  Trash2,
  UserCircle2,
  Users,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { clearAuthCache } from "@/components/Navbar";
import {
  NextClassCountdown,
  getNextDailyOccurrenceMs,
} from "@/components/teacher/NextClassCountdown";
import { EndClassConfirmModal } from "@/components/live/EndClassConfirmModal";
import { ConfirmDialog, type ConfirmDialogState } from "@/components/ConfirmDialog";
import { CourseResourcesModal } from "@/components/live/CourseResourcesModal";
import { CourseCurriculumModal } from "@/components/live/CourseCurriculumModal";
import { AttendanceMatrixCard } from "@/components/teacher/AttendanceMatrixCard";
import type { TeacherStudentRow } from "@/app/api/teacher/students/route";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import {
  DAY_SHORT_LABELS,
  formatTime12h,
  getCourseLaunchWindow,
  getSessionJoinWindow,
} from "@/lib/live-class-format";
import type {
  Course,
  LiveClass,
  LiveClassAttendanceRow,
  SafeUser,
} from "@/lib/types";

type TeacherTab = "courses" | "students" | "attendance" | "classes" | "profile";

function formatShortDate(iso?: string | null): string {
  if (!iso) return "TBA";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "TBA";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export default function TeacherPortalPage() {
  const router = useRouter();
  const [tab, setTab] = useState<TeacherTab>("courses");
  const [user, setUser] = useState<SafeUser | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [allStudents, setAllStudents] = useState<TeacherStudentRow[]>([]);
  const [uniqueStudentCount, setUniqueStudentCount] = useState(0);
  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Student directory filter
  const [studentSearch, setStudentSearch] = useState("");
  const [studentCourseFilter, setStudentCourseFilter] = useState("ALL");

  // Course announcement modal
  const [annCourse, setAnnCourse] = useState<Course | null>(null);
  const [annForm, setAnnForm] = useState({ title: "", message: "", pinned: true });
  const [postingAnn, setPostingAnn] = useState(false);

  // Edit course daily timing / notice modal (teacher-allowed fields!)
  const [editCourse, setEditCourse] = useState<Course | null>(null);
  const [editForm, setEditForm] = useState({
    dailyAutoStartEnabled: true,
    dailyStartTime: "19:00",
    durationMinutes: 60,
    activeDays: [1, 2, 3, 4, 5, 6] as number[],
    announcement: "",
    description: "",
    reason: "",
  });
  const [savingCourseEdit, setSavingCourseEdit] = useState(false);
  const [resourcesCourse, setResourcesCourse] = useState<Course | null>(null);
  const [workspaceCourse, setWorkspaceCourse] = useState<Course | null>(null);
  const [endTarget, setEndTarget] = useState<{
    title: string;
    roomCode?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [endingClass, setEndingClass] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  // Create class modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [classForm, setClassForm] = useState({
    title: "",
    subject: "",
    courseId: "",
    description: "",
    scheduledAt: "",
    durationMinutes: 60,
    startImmediately: false,
  });

  // Attendance modal
  const [attendanceModal, setAttendanceModal] = useState<{
    cls: LiveClass;
    rows: LiveClassAttendanceRow[];
    loading: boolean;
  } | null>(null);

  // Profile form
  const [profileForm, setProfileForm] = useState({
    name: "",
    mobile: "",
    subjectSpecialty: "",
    qualification: "",
    experienceYears: 0,
    bio: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const loadAll = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else {
        setLoading(true);
        setLoadError(null);
      }
      try {
        const [pSettled, crsSettled, cSettled, sSettled] = await Promise.allSettled([
          fetch("/api/teacher/profile", { cache: "no-store" }),
          fetch("/api/courses", { cache: "no-store" }),
          fetch("/api/live-classes", { cache: "no-store" }),
          fetch("/api/teacher/students", { cache: "no-store" }),
        ]);

        if (pSettled.status === "rejected") {
          if (!silent) {
            setLoadError("Network error while loading your teacher profile. Please check your connection and retry.");
          }
          return;
        }

        const pRes = pSettled.value;
        if (pRes.status === 401) {
          clearAuthCache();
          router.replace("/login");
          return;
        }

        const pJson = await pRes.json().catch(() => ({}));
        if (!pRes.ok || !pJson.user) {
          // Never bounce back to /login on 403/404/500 — avoids infinite redirect loop!
          if (!silent) {
            setLoadError(
              String(
                pJson.error ??
                  (pRes.status === 403
                    ? "This account does not have teacher access. Sign out and sign in with your teacher credentials."
                    : "Unable to load your teacher profile right now.")
              )
            );
          }
          return;
        }

        const u = pJson.user as SafeUser;
        setUser(u);
        setLoadError(null);
        setProfileForm((prev) =>
          silent && prev.name
            ? prev
            : {
                name: u.name ?? "",
                mobile: u.mobile ?? "",
                subjectSpecialty: u.subjectSpecialty ?? "",
                qualification: u.qualification ?? "",
                experienceYears: u.experienceYears ?? 0,
                bio: u.bio ?? "",
              }
        );
        setClassForm((f) => ({
          ...f,
          subject: f.subject || u.subjectSpecialty || "SSC CGL Batch",
        }));

        if (crsSettled.status === "fulfilled" && crsSettled.value.ok) {
          const crsJson = await crsSettled.value.json().catch(() => ({}));
          setCourses((crsJson.courses ?? []) as Course[]);
        }
        if (cSettled.status === "fulfilled" && cSettled.value.ok) {
          const cJson = await cSettled.value.json().catch(() => ({}));
          setTableReady(cJson.tableReady !== false);
          setClasses((cJson.classes ?? []) as LiveClass[]);
        }
        if (sSettled.status === "fulfilled" && sSettled.value.ok) {
          const sJson = await sSettled.value.json().catch(() => ({}));
          setAllStudents((sJson.students ?? []) as TeacherStudentRow[]);
          setUniqueStudentCount(Number(sJson.totalUniqueStudents ?? 0));
        }
      } catch {
        if (!silent) {
          setLoadError("Unexpected error while loading teacher dashboard. Please try again.");
        } else {
          setToast({ type: "err", text: "Failed to sync teacher dashboard." });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router]
  );

  useEffect(() => {
    loadAll(false);
    const id = window.setInterval(() => loadAll(true), 25_000);
    return () => window.clearInterval(id);
  }, [loadAll]);

  // Compute soonest upcoming class countdown across all courses & scheduled sessions
  const nextUp = useMemo(() => {
    const liveCls = classes.find((c) => c.status === "LIVE");
    if (liveCls) {
      return {
        isLive: true,
        title: liveCls.title,
        subtitle: liveCls.courseCode
          ? `${liveCls.courseCode} • Live Classroom Active`
          : liveCls.subject,
        targetMs: null as number | null,
        liveClassId: liveCls.id,
        course: null as Course | null,
      };
    }

    let best: {
      isLive: boolean;
      title: string;
      subtitle: string;
      targetMs: number;
      liveClassId: string | null;
      course: Course | null;
    } | null = null;

    const nowMs = Date.now();
    for (const cls of classes) {
      if (cls.status !== "SCHEDULED") continue;
      const ms = new Date(cls.scheduledAt).getTime();
      if (!Number.isNaN(ms) && ms > nowMs) {
        if (!best || ms < best.targetMs) {
          best = {
            isLive: false,
            title: cls.title,
            subtitle: `${cls.subject} • Scheduled Session`,
            targetMs: ms,
            liveClassId: cls.id,
            course: null,
          };
        }
      }
    }

    for (const c of courses) {
      if (!c.dailyAutoStartEnabled || c.status !== "ACTIVE") continue;
      const occ = getNextDailyOccurrenceMs(
        c.dailyStartTime,
        c.activeDays,
        c.durationMinutes,
        nowMs
      );
      if (occ && occ.targetMs > nowMs - c.durationMinutes * 60_000) {
        if (!best || occ.targetMs < best.targetMs) {
          best = {
            isLive: false,
            title: c.title,
            subtitle: `${c.code} • Daily ${formatTime12h(c.dailyStartTime)} IST`,
            targetMs: occ.targetMs,
            liveClassId: null,
            course: c,
          };
        }
      }
    }

    return best;
  }, [classes, courses]);

  const liveCount = classes.filter((c) => c.status === "LIVE").length;
  const scheduledCount = classes.filter((c) => c.status === "SCHEDULED").length;
  const totalAnnouncements = courses.reduce(
    (sum, c) => sum + (c.announcements?.length ?? 0),
    0
  );

  const studentsByCourse = useMemo(() => {
    const map = new Map<string, TeacherStudentRow[]>();
    for (const s of allStudents) {
      const list = map.get(s.courseId) ?? [];
      list.push(s);
      map.set(s.courseId, list);
    }
    return map;
  }, [allStudents]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return allStudents.filter((s) => {
      if (studentCourseFilter !== "ALL" && s.courseId !== studentCourseFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.enrollmentNo.toLowerCase().includes(q) ||
        s.college.toLowerCase().includes(q) ||
        s.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [allStudents, studentSearch, studentCourseFilter]);

  const exportStudentsCsv = () => {
    const header = [
      "Enrollment No",
      "Student Name",
      "College",
      "Degree",
      "City",
      "Course Code",
      "Course Title",
      "Enrolled Date",
      "Sessions Attended",
    ];
    const esc = (v: string | number) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = filteredStudents.map((s) =>
      [
        s.enrollmentNo,
        s.name,
        s.college,
        s.degree,
        s.city,
        s.courseCode,
        s.courseTitle,
        formatDateOnly(s.enrolledAt),
        s.sessionsAttended,
      ]
        .map(esc)
        .join(",")
    );
    const csv = [header.map(esc).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `my-course-students-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
      const json = await res.json().catch(() => ({}));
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

  const stopCourseLiveClass = async (course: Course) => {
    const classId = course.activeLiveClassId;
    if (!classId) return;
    // Instant optimistic UI update — don't wait for 4 background API calls!
    setCourses((prev) =>
      prev.map((x) =>
        x.id === course.id
          ? { ...x, activeLiveClassId: null, activeLiveClassStatus: null }
          : x
      )
    );
    setClasses((prev) =>
      prev.map((x) => (x.id === classId ? { ...x, status: "ENDED" as const } : x))
    );
    setToast({ type: "ok", text: `Ended live class for "${course.title}".` });
    try {
      const res = await fetch(`/api/live-classes/${classId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "ENDED" }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setToast({ type: "err", text: j.error ?? "Failed to end class. Please retry." });
        void loadAll(true);
        return;
      }
      void loadAll(true); // background sync (non-blocking)
    } catch {
      setToast({ type: "err", text: "Network error while ending class." });
      void loadAll(true);
    }
  };

  const postAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annCourse) return;
    setPostingAnn(true);
    try {
      const res = await fetch(`/api/courses/${annCourse.id}/announcements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(annForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: "err", text: json.error ?? "Failed to post announcement." });
        return;
      }
      setAnnCourse(null);
      setAnnForm({ title: "", message: "", pinned: true });
      setToast({ type: "ok", text: `Announcement posted to "${annCourse.title}"!` });
      await loadAll(true);
    } finally {
      setPostingAnn(false);
    }
  };

  const deleteAnnouncement = (courseId: string, annId: string) => {
    setConfirmDialog({
      title: "Remove Announcement?",
      message: "This announcement will be permanently deleted from the course feed and hidden from students.",
      confirmLabel: "Remove Announcement",
      tone: "danger",
      onConfirm: async () => {
        const res = await fetch(
          `/api/courses/${courseId}/announcements?announcementId=${encodeURIComponent(annId)}`,
          { method: "DELETE" }
        );
        if (res.ok) {
          setToast({ type: "ok", text: "Announcement removed." });
          void loadAll(true);
        }
      },
    });
  };

  const openEditTiming = (c: Course) => {
    setEditCourse(c);
    setEditForm({
      dailyAutoStartEnabled: c.dailyAutoStartEnabled,
      dailyStartTime: (c.dailyStartTime || "19:00").slice(0, 5),
      durationMinutes: c.durationMinutes,
      activeDays: c.activeDays.length > 0 ? c.activeDays : [1, 2, 3, 4, 5, 6],
      announcement: c.announcement ?? "",
      description: c.description ?? "",
      reason: "",
    });
  };

  const saveTiming = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCourse) return;
    setSavingCourseEdit(true);
    try {
      const res = await fetch(`/api/courses/${editCourse.id}/schedule-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dailyAutoStartEnabled: editForm.dailyAutoStartEnabled,
          dailyStartTime: editForm.dailyStartTime.slice(0, 5),
          durationMinutes: Number(editForm.durationMinutes) || 60,
          activeDays: editForm.activeDays,
          reason: editForm.reason.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: "err", text: json.error ?? "Failed to submit schedule change request." });
        return;
      }
      setEditCourse(null);
      setToast({
        type: "ok",
        text: `Schedule change request sent for "${editCourse.title}"! Once Admin approves, it applies automatically to all enrolled students.`,
      });
      await loadAll(true);
    } finally {
      setSavingCourseEdit(false);
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setToast(null);
    try {
      const res = await fetch("/api/live-classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...classForm,
          courseId: classForm.courseId || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: "err", text: json.error ?? "Failed to create class." });
        return;
      }
      setCreateOpen(false);
      await loadAll(true);
      if (json.liveClass?.id && classForm.startImmediately) {
        router.push(`/live/${json.liveClass.id}`);
      } else {
        setToast({ type: "ok", text: "Live class created!" });
      }
    } finally {
      setCreating(false);
    }
  };

  const setStatus = async (cls: LiveClass, status: "LIVE" | "ENDED") => {
    const prevStatus = cls.status;
    // Instant optimistic update — zero blocking wait on full dashboard refresh!
    setClasses((prev) => prev.map((x) => (x.id === cls.id ? { ...x, status } : x)));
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
      text: status === "LIVE" ? `"${cls.title}" is now LIVE!` : `"${cls.title}" stopped & ended.`,
    });
    try {
      const res = await fetch(`/api/live-classes/${cls.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Roll back on server rejection
        setClasses((prev) =>
          prev.map((x) => (x.id === cls.id ? { ...x, status: prevStatus } : x))
        );
        setToast({ type: "err", text: json.error ?? "Failed to update class status." });
        void loadAll(true);
        return;
      }
      void loadAll(true);
    } catch {
      setClasses((prev) =>
        prev.map((x) => (x.id === cls.id ? { ...x, status: prevStatus } : x))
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

  const openAttendance = async (cls: LiveClass) => {
    setAttendanceModal({ cls, rows: [], loading: true });
    try {
      const res = await fetch(`/api/live-classes/${cls.id}/attendance`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      setAttendanceModal({
        cls,
        rows: (json.attendance ?? []) as LiveClassAttendanceRow[],
        loading: false,
      });
    } catch {
      setAttendanceModal({ cls, rows: [], loading: false });
    }
  };

  const copyLink = (id: string) => {
    navigator.clipboard?.writeText(`${window.location.origin}/live/${id}`).catch(() => null);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/teacher/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: "err", text: json.error ?? "Failed to update profile." });
        return;
      }
      setUser(json.user as SafeUser);
      setToast({ type: "ok", text: "Teacher profile updated!" });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    clearAuthCache();
    router.replace("/login");
  };

  if (loading && !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F4F6FB]">
        <Loader2 className="h-7 w-7 animate-spin text-[#2B4EFF]" />
        <p className="text-sm font-semibold text-slate-600">Loading Teacher Dashboard...</p>
      </div>
    );
  }

  if (!user && loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6FB] px-4">
        <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-extrabold text-[#0B1221]">
            Could Not Open Teacher Dashboard
          </h1>
          <p className="mt-2 text-xs font-semibold text-rose-700">{loadError}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => loadAll(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out &amp; Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6FB] flex flex-col">
      {/* Dark Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1221] text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2B4EFF] to-indigo-600">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold">
                {user?.name} — Teacher Portal
              </p>
              <p className="truncate text-[11px] text-amber-300">
                {user?.subjectSpecialty || "Faculty Member"}
                {user?.qualification ? ` • ${user.qualification}` : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Auto-Sync
            </span>
            <button
              type="button"
              onClick={() => loadAll(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
            >
              {loggingOut ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              Sign Out
            </button>
          </div>
        </div>

        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-2.5 sm:px-6">
          {[
            { id: "courses" as TeacherTab, label: `My Courses (${courses.length})`, icon: BookOpen },
            {
              id: "students" as TeacherTab,
              label: `My Students (${allStudents.length})`,
              icon: Users,
            },
            {
              id: "attendance" as TeacherTab,
              label: "Attendance Matrix",
              icon: BarChart3,
            },
            {
              id: "classes" as TeacherTab,
              label: `Live Classes (${classes.length})`,
              icon: Video,
            },
            { id: "profile" as TeacherTab, label: "Teacher Profile", icon: UserCircle2 },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === item.id
                  ? "bg-white text-[#0B1221]"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <item.icon className="h-3.5 w-3.5" /> {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {toast && (
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold ${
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

        {/* HERO WELCOME + NEXT CLASS COUNTDOWN */}
        <section className="relative overflow-hidden rounded-3xl bg-[#060B18] p-6 text-white shadow-sm sm:p-8">
          <div className="pointer-events-none absolute -top-24 right-0 h-64 w-64 rounded-full bg-[#2B4EFF]/35 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-amber-500/20 blur-3xl" />

          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="min-w-0 max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold text-amber-300">
                <GraduationCap className="h-3.5 w-3.5" /> Faculty Command Center
              </span>
              <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Welcome back, {user?.name?.split(" ")[0] || "Teacher"}!
              </h1>
              <p className="mt-1.5 text-sm text-slate-300">
                {nextUp
                  ? `${nextUp.isLive ? "Currently LIVE:" : "Up Next:"} ${nextUp.title} (${nextUp.subtitle})`
                  : "Manage your assigned courses, monitor all enrolled students, post announcements, and host live camera classrooms."}
              </p>

              <div className="mt-4 flex flex-wrap gap-2.5">
                {nextUp?.liveClassId ? (
                  (() => {
                    const clsMatch = classes.find((x) => x.id === nextUp.liveClassId);
                    const win = clsMatch
                      ? getSessionJoinWindow(clsMatch.scheduledAt, clsMatch.status)
                      : { canLaunch: nextUp.isLive, reason: "" };
                    return win.canLaunch ? (
                      <Link
                        href={`/live/${nextUp.liveClassId}`}
                        className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold text-white shadow-md ${
                          nextUp.isLive
                            ? "bg-red-600 hover:bg-red-700"
                            : "bg-[#2B4EFF] hover:bg-[#1E38CC]"
                        }`}
                      >
                        <Video className="h-4 w-4" />
                        {nextUp.isLive ? "Enter Live Classroom Now" : "Open Scheduled Room"}
                      </Link>
                    ) : (
                      <span
                        title={win.reason}
                        className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-300"
                      >
                        <Clock className="h-4 w-4 text-amber-300" />
                        {win.opensAtLabel ? `Opens ${win.opensAtLabel}` : "Opens 30m before class"}
                      </span>
                    );
                  })()
                ) : nextUp?.course ? (
                  (() => {
                    const win = getCourseLaunchWindow(nextUp.course);
                    return win.canLaunch ? (
                      <button
                        type="button"
                        disabled={busyId === nextUp.course.id}
                        onClick={() => launchCourseNow(nextUp.course!)}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                      >
                        <Video className="h-4 w-4" /> Launch {nextUp.course.code} Now
                      </button>
                    ) : (
                      <span
                        title={win.reason}
                        className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-300"
                      >
                        <Clock className="h-4 w-4 text-amber-300" />
                        {win.opensAtLabel ? `Opens ${win.opensAtLabel}` : "Opens 30m before class"}
                      </span>
                    );
                  })()
                ) : (
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
                  >
                    <Plus className="h-4 w-4" /> Start Quick Live Class
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab("students")}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  <Users className="h-4 w-4" /> View All Students ({uniqueStudentCount})
                </button>
              </div>
            </div>

            <div className="shrink-0">
              <NextClassCountdown
                variant="hero"
                isLive={Boolean(nextUp?.isLive)}
                targetMs={nextUp?.targetMs ?? null}
                label={nextUp ? "Next Upcoming Class" : "Daily Schedule"}
              />
            </div>
          </div>
        </section>

        {/* 5-CARD KPI STRIP */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Assigned Courses
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#2B4EFF] tabular-nums">
              {courses.length}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
              Enrolled Students
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-700 tabular-nums">
              {uniqueStudentCount}
            </p>
          </div>
          <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4 shadow-sm">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-red-700">
              Live Right Now
            </p>
            <p className="mt-1 text-2xl font-extrabold text-red-600 tabular-nums">
              {liveCount}
            </p>
          </div>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 shadow-sm">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
              Scheduled Sessions
            </p>
            <p className="mt-1 text-2xl font-extrabold text-indigo-700 tabular-nums">
              {scheduledCount}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
              Announcements
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-800 tabular-nums">
              {totalAnnouncements}
            </p>
          </div>
        </section>

        {!tableReady && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
            Live Classes database tables are not initialized yet. Ask the admin to run the latest SQL migration.
          </div>
        )}

        {/* ================= TAB 1: ASSIGNED COURSES ================= */}
        {tab === "courses" && (
          <div className="space-y-5">
            {courses.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <BookOpen className="mx-auto h-10 w-10 text-slate-400" />
                <p className="mt-3 text-sm font-extrabold text-[#0B1221]">
                  No courses assigned to you yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Once the Admin assigns a course/batch, it appears here with daily countdowns, enrolled students, and live launch controls.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {courses.map((c) => {
                  const isLive = c.activeLiveClassStatus === "LIVE";
                  const nextOcc = c.dailyAutoStartEnabled
                    ? getNextDailyOccurrenceMs(
                        c.dailyStartTime,
                        c.activeDays,
                        c.durationMinutes
                      )
                    : null;
                  const courseStudents = studentsByCourse.get(c.id) ?? [];

                  return (
                    <article
                      key={c.id}
                      className={`overflow-hidden rounded-3xl border bg-white shadow-sm lg:flex lg:items-stretch ${
                        isLive ? "border-red-300 ring-1 ring-red-200" : "border-slate-200"
                      }`}
                    >
                      {c.bannerImageUrl && (
                        <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#0B1221] lg:aspect-auto lg:min-h-[240px] lg:w-[340px] xl:w-[380px]">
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

                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
                        {/* Badges + Live Countdown */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#2B4EFF]">
                              {c.code}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                c.fee > 0
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {c.fee > 0 ? "Paid Batch" : "Free Batch"}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                              {courseStudents.length || c.enrollmentCount || 0} enrolled
                            </span>
                          </div>
                          <NextClassCountdown
                            isLive={isLive}
                            targetMs={nextOcc?.targetMs ?? null}
                          />
                        </div>

                        <div>
                          <h3 className="text-lg font-extrabold text-[#0B1221]">{c.title}</h3>
                          <p className="text-xs font-semibold text-slate-500">
                            {c.subject} • {c.durationMinutes} min/day •{" "}
                            {c.dailyAutoStartEnabled
                              ? `Daily ${formatTime12h(c.dailyStartTime)} IST (${c.activeDays
                                  .map((d) => DAY_SHORT_LABELS[d])
                                  .join(", ")})`
                              : "Manual Launch"}
                          </p>
                          {c.description && (
                            <p className="mt-1.5 text-xs text-slate-600">{c.description}</p>
                          )}
                        </div>

                        {/* Batch Dates Strip */}
                        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                          <div>
                            <p className="text-[9px] font-extrabold uppercase text-slate-500">
                              Reg. Start
                            </p>
                            <p className="text-[11px] font-bold text-[#0B1221]">
                              {formatShortDate(c.registrationStartDate)}
                            </p>
                          </div>
                          <div className="border-x border-slate-200 px-1">
                            <p className="text-[9px] font-extrabold uppercase text-amber-700">
                              Reg. End
                            </p>
                            <p className="text-[11px] font-bold text-[#0B1221]">
                              {formatShortDate(c.registrationEndDate)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[9px] font-extrabold uppercase text-emerald-700">
                              Starts On
                            </p>
                            <p className="text-[11px] font-bold text-[#0B1221]">
                              {formatShortDate(c.startDate)}
                            </p>
                          </div>
                        </div>

                        {/* Pinned Announcement & Recent Feed */}
                        {c.announcement && (
                          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-900">
                            <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                            <p className="min-w-0 flex-1 max-h-24 overflow-y-auto whitespace-pre-line text-xs font-semibold leading-relaxed">
                              {c.announcement}
                            </p>
                          </div>
                        )}

                        {c.announcements && c.announcements.length > 0 && (
                          <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                            <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                              Recent Announcements ({c.announcements.length})
                            </p>
                            {c.announcements.slice(0, 2).map((a) => (
                              <div
                                key={a.id}
                                className="flex items-start justify-between gap-2 rounded-xl bg-white px-3 py-2 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-[#0B1221]">{a.title}</p>
                                  <p className="text-slate-600">{a.message}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => deleteAnnouncement(c.id, a.id)}
                                  className="shrink-0 text-rose-500 hover:text-rose-700"
                                  title="Delete announcement"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Enrolled Students Quick Preview */}
                        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-900">
                              <Users className="h-3.5 w-3.5 text-emerald-600" />
                              Enrolled Students ({courseStudents.length})
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setStudentCourseFilter(c.id);
                                setTab("students");
                              }}
                              className="text-[11px] font-extrabold text-[#2B4EFF] hover:underline"
                            >
                              View All →
                            </button>
                          </div>
                          {courseStudents.length === 0 ? (
                            <p className="mt-1 text-[11px] text-slate-500">
                              No approved students enrolled yet.
                            </p>
                          ) : (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {courseStudents.slice(0, 4).map((s) => (
                                <span
                                  key={s.id}
                                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0B1221]"
                                >
                                  {s.name}
                                  {s.sessionsAttended > 0 && (
                                    <span className="text-[9px] text-emerald-700">
                                      ({s.sessionsAttended}✓)
                                    </span>
                                  )}
                                </span>
                              ))}
                              {courseStudents.length > 4 && (
                                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                                  +{courseStudents.length - 4} more
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        {(() => {
                          const launchWin = getCourseLaunchWindow(c);
                          return (
                            <div className="space-y-2">
                              {!isLive && !launchWin.canLaunch && (
                                <p className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-900">
                                  <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                                  {launchWin.reason}
                                </p>
                              )}
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={busyId === c.id || (!isLive && !launchWin.canLaunch)}
                                  onClick={() => launchCourseNow(c)}
                                  title={isLive ? "Open active classroom" : launchWin.reason}
                                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                                    isLive
                                      ? "bg-[#2B4EFF] text-white hover:bg-[#1E38CC]"
                                      : launchWin.canLaunch
                                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                        : "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400"
                                  }`}
                                >
                                  <Video className="h-3.5 w-3.5" />
                                  {isLive
                                    ? "Open Live Cam Grid"
                                    : launchWin.canLaunch
                                      ? "Launch Live Class"
                                      : launchWin.opensAtLabel
                                        ? `Opens ${launchWin.opensAtLabel}`
                                        : "Locked (30m before class)"}
                                </button>
                                {isLive && (
                                  <button
                                    type="button"
                                    disabled={busyId === c.id}
                                    onClick={() =>
                                      setEndTarget({
                                        title: c.title,
                                        roomCode: c.code,
                                        onConfirm: async () => {
                                          setEndingClass(true);
                                          try {
                                            await stopCourseLiveClass(c);
                                          } finally {
                                            setEndingClass(false);
                                            setEndTarget(null);
                                          }
                                        },
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3.5 py-2.5 text-xs font-extrabold text-white hover:bg-red-700"
                                  >
                                    <Square className="h-3 w-3" /> Stop / End
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setWorkspaceCourse(c)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                                  title="Syllabus tracker, homework & doubt Q&A"
                                >
                                  <BookOpen className="h-3.5 w-3.5" /> LMS Workspace
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setResourcesCourse(c)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100"
                                  title="Manage recorded replays & PDF notes"
                                >
                                  <FileText className="h-3.5 w-3.5" /> Replays / Notes
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAnnCourse(c);
                                    setAnnForm({ title: "", message: "", pinned: true });
                                  }}
                                  className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                                >
                                  <Megaphone className="h-3.5 w-3.5" /> Announce
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditTiming(c)}
                                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                                >
                                  Request Time Change
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: ALL ENROLLED STUDENTS ================= */}
        {tab === "students" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <h2 className="text-lg font-extrabold text-[#0B1221]">
                  All Enrolled Students ({filteredStudents.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Every approved student across all your assigned courses, with live class attendance counts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Search name, college..."
                    className="rounded-xl border border-slate-300 bg-slate-50 py-2 pr-3 pl-8 text-xs outline-none focus:border-[#2B4EFF]"
                  />
                </div>
                <select
                  value={studentCourseFilter}
                  onChange={(e) => setStudentCourseFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1221] outline-none"
                >
                  <option value="ALL">All Courses ({courses.length})</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
                {filteredStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={exportStudentsCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </button>
                )}
              </div>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <Users className="mx-auto h-10 w-10 text-slate-400" />
                <p className="mt-3 text-sm font-extrabold text-[#0B1221]">
                  No enrolled students match your filter
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full min-w-[700px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Enrollment</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">College / Degree</th>
                      <th className="px-4 py-3">Course Batch</th>
                      <th className="px-4 py-3">Enrolled On</th>
                      <th className="px-4 py-3 text-right">Attendance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono font-extrabold text-[#2B4EFF]">
                          {s.enrollmentNo}
                        </td>
                        <td className="px-4 py-3 font-bold text-[#0B1221]">
                          {s.name}
                          {s.city && (
                            <p className="text-[10px] font-normal text-slate-500">{s.city}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {s.college || "—"}
                          {s.degree && (
                            <p className="text-[10px] text-slate-500">{s.degree}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#2B4EFF]">
                            {s.courseCode}
                          </span>
                          <p className="mt-0.5 text-[11px] font-semibold text-slate-700">
                            {s.courseTitle}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {formatDateOnly(s.enrolledAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 tabular-nums">
                            {s.sessionsAttended} session{s.sessionsAttended === 1 ? "" : "s"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB: ATTENDANCE MATRIX & REPLAY NUDGE ================= */}
        {tab === "attendance" && (
          <div className="space-y-5">
            <AttendanceMatrixCard courses={courses} />
          </div>
        )}

        {/* ================= TAB 3: LIVE CLASSES & COUNTDOWNS ================= */}
        {tab === "classes" && (
          <div className="space-y-5">
            {/* Classroom Features Quick Guide */}
            <div className="grid gap-3 rounded-3xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs sm:grid-cols-3">
              <div className="flex items-center gap-2.5 font-semibold text-indigo-900">
                <Camera className="h-4 w-4 shrink-0 text-[#2B4EFF]" />
                <span>View all online student cams on one screen &amp; click any tile to zoom.</span>
              </div>
              <div className="flex items-center gap-2.5 font-semibold text-indigo-900">
                <Volume2 className="h-4 w-4 shrink-0 text-red-600" />
                <span>Speaking students highlight automatically with a <strong>RED border</strong>.</span>
              </div>
              <div className="flex items-center gap-2.5 font-semibold text-indigo-900">
                <Square className="h-4 w-4 shrink-0 text-rose-600" />
                <span>Use <strong>Stop / End</strong> anytime to close the class for all students.</span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
              >
                <Plus className="h-4 w-4" /> Start / Schedule Live Class
              </button>
            </div>

            {classes.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <Video className="mx-auto h-10 w-10 text-slate-400" />
                <p className="mt-3 text-sm font-extrabold text-[#0B1221]">No live classes yet</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {classes.map((cls) => {
                  const schedMs = new Date(cls.scheduledAt).getTime();
                  const showCountdown =
                    cls.status === "SCHEDULED" && !Number.isNaN(schedMs) && schedMs > Date.now();
                  return (
                    <div
                      key={cls.id}
                      className={`flex flex-col justify-between rounded-3xl border bg-white p-5 shadow-sm ${
                        cls.status === "LIVE"
                          ? "border-red-300 ring-1 ring-red-200"
                          : "border-slate-200"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                cls.status === "LIVE"
                                  ? "bg-red-100 text-red-700"
                                  : cls.status === "ENDED"
                                    ? "bg-slate-100 text-slate-600"
                                    : "bg-indigo-100 text-[#2B4EFF]"
                              }`}
                            >
                              <Radio
                                className={`h-3 w-3 ${cls.status === "LIVE" ? "animate-pulse" : ""}`}
                              />
                              {cls.status}
                            </span>
                            {cls.courseCode && (
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#2B4EFF]">
                                {cls.courseCode}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-slate-400">
                            {cls.roomCode}
                          </span>
                        </div>

                        <h3 className="mt-3 text-base font-extrabold text-[#0B1221]">
                          {cls.title}
                        </h3>
                        <p className="mt-0.5 text-xs font-semibold text-[#2B4EFF]">
                          {cls.subject}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" /> {formatDateTime(cls.scheduledAt)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" /> {cls.durationMinutes} min
                          </span>
                        </div>

                        {showCountdown && (
                          <div className="mt-3">
                            <NextClassCountdown targetMs={schedMs} />
                          </div>
                        )}
                      </div>

                      <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
                        {(() => {
                          const clsWin = getSessionJoinWindow(
                            cls.scheduledAt,
                            cls.status,
                            Date.now(),
                            cls.durationMinutes
                          );
                          return (
                            <>
                              {clsWin.canLaunch ? (
                                <Link
                                  href={`/live/${cls.id}`}
                                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
                                >
                                  <Video className="h-3.5 w-3.5" />
                                  {cls.status === "LIVE" ? "Enter Live Class" : "Open Classroom"}
                                </Link>
                              ) : (
                                <div
                                  title={clsWin.reason}
                                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2.5 text-[11px] font-bold text-slate-500"
                                >
                                  <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                                  <span className="truncate">{clsWin.reason}</span>
                                </div>
                              )}
                              <div className="flex flex-wrap gap-1.5">
                                {cls.status !== "LIVE" ? (
                                  <button
                                    type="button"
                                    disabled={busyId === cls.id || !clsWin.canLaunch}
                                    onClick={() => setStatus(cls, "LIVE")}
                                    title={clsWin.reason}
                                    className={`flex-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                                      clsWin.canLaunch
                                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                        : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                                    }`}
                                  >
                                    Go Live
                                  </button>
                                ) : (
                            <button
                              type="button"
                              disabled={busyId === cls.id}
                              onClick={() =>
                                setEndTarget({
                                  title: cls.title,
                                  roomCode: cls.roomCode,
                                  onConfirm: async () => {
                                    setEndingClass(true);
                                    try {
                                      await setStatus(cls, "ENDED");
                                    } finally {
                                      setEndingClass(false);
                                      setEndTarget(null);
                                    }
                                  },
                                })
                              }
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-red-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-red-700"
                            >
                              <Square className="h-3 w-3" /> Stop / End
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => copyLink(cls.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700"
                          >
                            {copiedId === cls.id ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            Link
                          </button>
                          <button
                            type="button"
                            onClick={() => openAttendance(cls)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700"
                          >
                            <Users className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === cls.id}
                            onClick={() => deleteClass(cls)}
                            className="rounded-xl border border-rose-100 bg-rose-50/70 p-1.5 text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                              </>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 4: TEACHER PROFILE ================= */}
        {tab === "profile" && user && (
          <form
            onSubmit={saveProfile}
            className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <h2 className="text-lg font-extrabold text-[#0B1221]">Teacher Profile</h2>
            <p className="mt-1 text-xs text-slate-500">
              Account created by Admin. Students see your name, subject, and qualification on Course &amp; Live Class cards.
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Email</label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Mobile <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="tel"
                  value={profileForm.mobile}
                  onChange={(e) =>
                    setProfileForm((f) => ({
                      ...f,
                      mobile: e.target.value.replace(/\D/g, "").slice(0, 10),
                    }))
                  }
                  placeholder="Optional 10-digit number"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Subject Specialty
                </label>
                <input
                  type="text"
                  value={profileForm.subjectSpecialty}
                  onChange={(e) =>
                    setProfileForm((f) => ({ ...f, subjectSpecialty: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Qualification
                </label>
                <input
                  type="text"
                  value={profileForm.qualification}
                  onChange={(e) =>
                    setProfileForm((f) => ({ ...f, qualification: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Experience (Years)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={profileForm.experienceYears}
                  onChange={(e) =>
                    setProfileForm((f) => ({
                      ...f,
                      experienceYears: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Short Bio</label>
                <textarea
                  rows={3}
                  value={profileForm.bio}
                  onChange={(e) => setProfileForm((f) => ({ ...f, bio: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF]"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-6 py-3 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
              >
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Teacher Profile
              </button>
            </div>
          </form>
        )}
      </main>

      {/* POST COURSE ANNOUNCEMENT MODAL */}
      {annCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={postAnnouncement}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0B1221]">
                <Megaphone className="h-4 w-4 text-amber-600" /> Post Announcement
              </h3>
              <button type="button" onClick={() => setAnnCourse(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">{annCourse.title}</p>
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
                placeholder="Homework, notes, topic update..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#2B4EFF]"
              />
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={annForm.pinned}
                  onChange={(e) => setAnnForm((f) => ({ ...f, pinned: e.target.checked }))}
                  className="h-4 w-4 accent-amber-500"
                />
                Pin as live banner in classroom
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
                className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-[#0B1221]"
              >
                {postingAnn ? "Posting..." : "Post Announcement"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT COURSE DAILY TIMING / NOTICE MODAL */}
      {editCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveTiming}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0B1221]">
                Request Schedule Change — {editCourse.code}
              </h3>
              <button type="button" onClick={() => setEditCourse(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <p className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] font-semibold text-[#2B4EFF]">
              Schedule changes require <strong>Admin approval</strong>. Once approved, the updated timing applies automatically to all enrolled students and notifies them.
            </p>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
              <span>Daily Auto-Start (IST)</span>
              <input
                type="checkbox"
                checked={editForm.dailyAutoStartEnabled}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, dailyAutoStartEnabled: e.target.checked }))
                }
                className="h-4 w-4 accent-amber-600"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Start Time</label>
                <input
                  type="time"
                  value={editForm.dailyStartTime}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, dailyStartTime: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Minutes</label>
                <input
                  type="number"
                  min={10}
                  max={360}
                  value={editForm.durationMinutes}
                  onChange={(e) =>
                    setEditForm((f) => ({
                      ...f,
                      durationMinutes: Number(e.target.value) || 60,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Active Days</label>
              <div className="flex flex-wrap gap-1.5">
                {DAY_SHORT_LABELS.map((label, idx) => {
                  const active = editForm.activeDays.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() =>
                        setEditForm((f) => {
                          const has = f.activeDays.includes(idx);
                          const next = has
                            ? f.activeDays.filter((x) => x !== idx)
                            : [...f.activeDays, idx].sort();
                          return { ...f, activeDays: next.length > 0 ? next : [idx] };
                        })
                      }
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                        active
                          ? "bg-[#2B4EFF] text-white"
                          : "border border-slate-300 bg-white text-slate-600"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Reason for Time Change <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <textarea
                rows={2}
                value={editForm.reason}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, reason: e.target.value }))
                }
                placeholder="e.g., Moving to 8:00 PM IST for better student attendance..."
                className="w-full rounded-xl border border-slate-300 p-2.5 text-xs outline-none focus:border-[#2B4EFF]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditCourse(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCourseEdit}
                className="rounded-xl bg-[#2B4EFF] px-5 py-2 text-xs font-extrabold text-white"
              >
                {savingCourseEdit ? "Submitting..." : "Submit for Admin Approval"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QUICK CREATE CLASS MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateClass}
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#0B1221]">Launch Live Class</h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={classForm.title}
                onChange={(e) => setClassForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Class Title *"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF]"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={classForm.courseId}
                  onChange={(e) => setClassForm((f) => ({ ...f, courseId: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none"
                >
                  <option value="">Standalone Class</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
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
                  placeholder="Minutes"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none"
                />
              </div>
              <input
                type="datetime-local"
                value={classForm.scheduledAt}
                onChange={(e) => setClassForm((f) => ({ ...f, scheduledAt: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none"
              />
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
                <input
                  type="checkbox"
                  checked={classForm.startImmediately}
                  onChange={(e) =>
                    setClassForm((f) => ({ ...f, startImmediately: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
                Go LIVE immediately
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2 text-xs font-extrabold text-white"
              >
                {creating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {classForm.startImmediately ? "Launch Now" : "Schedule"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ATTENDANCE MODAL */}
      {attendanceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#0B1221]">
                Attendance — {attendanceModal.cls.title}
              </h3>
              <button type="button" onClick={() => setAttendanceModal(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            {attendanceModal.loading ? (
              <div className="py-10 text-center text-xs text-slate-500">Loading...</div>
            ) : attendanceModal.rows.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">No students joined yet.</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Student</th>
                    <th className="px-4 py-2.5">College</th>
                    <th className="px-4 py-2.5">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendanceModal.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 font-bold">{r.studentName}</td>
                      <td className="px-4 py-2.5 text-slate-600">{r.studentCollege || "—"}</td>
                      <td className="px-4 py-2.5 text-slate-600">{formatDateTime(r.joinedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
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
        onConfirm={() => {
          endTarget?.onConfirm();
        }}
      />

      {/* Professional Confirmation Dialog (replaces browser alert/confirm) */}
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
