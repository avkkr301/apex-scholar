"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bell, Download, Loader2, Users } from "lucide-react";
import type { Course } from "@/lib/types";

interface MatrixData {
  courseTitle: string;
  courseCode: string;
  sessions: Array<{ id: string; title: string; date: string }>;
  students: Array<{
    userId: string;
    enrollmentNo: string;
    name: string;
    college: string;
    presentCount: number;
    totalSessions: number;
    percent: number;
    atRisk: boolean;
    record: Record<string, number | null>;
  }>;
}

export function AttendanceMatrixCard({ courses }: { courses: Course[] }) {
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [data, setData] = useState<MatrixData | null>(null);
  const [loading, setLoading] = useState(false);
  const [nudging, setNudging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async (cid: string) => {
    if (!cid) return;
    setLoading(true);
    setToast(null);
    try {
      const res = await fetch(`/api/courses/${cid}/attendance-matrix`, { cache: "no-store" });
      if (res.ok) setData((await res.json()) as MatrixData);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!courseId && courses[0]?.id) setCourseId(courses[0].id);
  }, [courses, courseId]);

  useEffect(() => {
    if (courseId) load(courseId);
  }, [courseId, load]);

  if (courses.length === 0) return null;

  const atRiskCount = (data?.students ?? []).filter((s) => s.atRisk).length;

  const exportCsv = () => {
    if (!data) return;
    const headers = ["Enrollment", "Student", "College", ...data.sessions.map((s) => s.date), "Attended", "Percent"];
    const rows = data.students.map((st) => [
      st.enrollmentNo,
      st.name,
      st.college,
      ...data.sessions.map((s) => (st.record[s.id] !== null ? `${st.record[s.id]}m` : "A")),
      `${st.presentCount}/${st.totalSessions}`,
      `${st.percent}%`,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-matrix-${data.courseCode || "course"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sendMissedYouNudge = async () => {
    if (!data || !courseId) return;
    setNudging(true);
    setToast(null);
    try {
      const res = await fetch("/api/teacher/nudge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          title: `We missed you in ${data.courseCode}!`,
          message: `Catch up on the latest recorded replay & PDF notes for ${data.courseTitle} inside your Live Classes tab.`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      setToast(res.ok ? "Reminder nudge sent to students' Notification Bell!" : json.error ?? "Failed to send nudge.");
    } finally {
      setNudging(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0B1221]">
            <Users className="h-4.5 w-4.5 text-[#2B4EFF]" />
            Date-by-Date Attendance Matrix
          </h3>
          <p className="text-xs text-slate-500">
            Track every student across every live class. Students below 60% are flagged automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold outline-none"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={nudging || !courseId}
            onClick={sendMissedYouNudge}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
          >
            <Bell className="h-3.5 w-3.5" /> {nudging ? "Sending..." : "Nudge Replay"}
          </button>
          {data && data.students.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-3 py-2 text-xs font-extrabold text-white"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          )}
        </div>
      </div>

      {toast && (
        <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
          {toast}
        </p>
      )}

      {atRiskCount > 0 && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {atRiskCount} student{atRiskCount === 1 ? "" : "s"} below 60% attendance — consider sending a replay nudge.
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-[#2B4EFF]" />
        </div>
      ) : !data || data.students.length === 0 ? (
        <p className="py-10 text-center text-xs text-slate-500">
          No approved students enrolled in this course yet.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500">
              <tr>
                <th className="sticky left-0 bg-slate-50 px-4 py-3">Student</th>
                {data.sessions.map((s) => (
                  <th key={s.id} className="px-2.5 py-3 text-center whitespace-nowrap" title={s.title}>
                    {s.date}
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.students.map((st) => (
                <tr key={st.userId} className={st.atRisk ? "bg-rose-50/40" : "hover:bg-slate-50/70"}>
                  <td className="sticky left-0 bg-inherit px-4 py-2.5">
                    <p className="font-bold text-[#0B1221]">{st.name}</p>
                    <p className="font-mono text-[10px] text-slate-500">{st.enrollmentNo}</p>
                  </td>
                  {data.sessions.map((s) => {
                    const mins = st.record[s.id];
                    return (
                      <td key={s.id} className="px-2.5 py-2.5 text-center">
                        {mins !== null ? (
                          <span className="inline-flex rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                            {mins}m
                          </span>
                        ) : (
                          <span className="inline-flex rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                            A
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                        st.atRisk
                          ? "bg-rose-100 text-rose-700"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {st.percent}% ({st.presentCount}/{st.totalSessions})
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
