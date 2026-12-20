"use client";

import { useMemo, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  Search,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { formatDateOnly, formatDateTime, formatINR, getRegistrationStatusMeta } from "@/lib/format";
import type { RegistrationStatus, SafeUser } from "@/lib/types";

export interface AdminStudentRegSummary {
  id: string;
  regNo: string;
  examCode: string;
  examTitle: string;
  status: RegistrationStatus;
  feeAmount: number;
  utrNumber: string | null;
  createdAt: string;
  attemptStatus: string | null;
  tabSwitchCount: number;
  score: number | null;
  totalMarks: number | null;
  accuracy: number | null;
  rank: number | null;
  passed: boolean | null;
}

export interface AdminStudentRow extends SafeUser {
  isActive: boolean;
  bannedUntil: string | null;
  lastSignInAt: string | null;
  appliedCount: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  attemptedCount: number;
  publishedResultCount: number;
  totalFeePaid: number;
  bestRank: number | null;
  avgAccuracy: number | null;
  registrations: AdminStudentRegSummary[];
}

interface AdminStudentsTabProps {
  students: AdminStudentRow[];
  onRefresh: () => Promise<void>;
}

type StudentFilter = "ALL" | "ACTIVE" | "DISABLED" | "APPLIED" | "NO_EXAM";

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminStudentsTab({ students, onRefresh }: AdminStudentsTabProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StudentFilter>("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<AdminStudentRow | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const activeCount = useMemo(
    () => students.filter((s) => s.isActive).length,
    [students]
  );
  const disabledCount = students.length - activeCount;
  const appliedStudentsCount = useMemo(
    () => students.filter((s) => s.appliedCount > 0).length,
    [students]
  );
  const totalAttemptsCount = useMemo(
    () => students.reduce((sum, s) => sum + s.attemptedCount, 0),
    [students]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (filter === "ACTIVE" && !s.isActive) return false;
      if (filter === "DISABLED" && s.isActive) return false;
      if (filter === "APPLIED" && s.appliedCount === 0) return false;
      if (filter === "NO_EXAM" && s.appliedCount > 0) return false;
      if (q) {
        const hay = [
          s.name,
          s.email,
          s.mobile,
          s.college,
          s.course,
          s.branch,
          s.rollNo,
          s.city,
          s.state,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, filter, search]);

  const toggleStatus = async (student: AdminStudentRow, nextActive: boolean) => {
    if (!nextActive) {
      const confirmed = window.confirm(
        `Disable account for ${student.name} (${student.email})? They will be unable to sign in, apply for exams, or take tests until re-enabled.`
      );
      if (!confirmed) return;
    }

    setBusyId(student.id);
    setToast(null);
    try {
      const res = await fetch(`/api/admin/students/${student.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        setToast({ type: "error", text: json.error ?? "Failed to update account status." });
        return;
      }
      setToast({
        type: "success",
        text: `${student.name}'s account has been ${nextActive ? "enabled" : "disabled"}.`,
      });
      if (reportTarget?.id === student.id) {
        setReportTarget({ ...reportTarget, isActive: nextActive });
      }
      await onRefresh();
    } catch {
      setToast({ type: "error", text: "Network error while updating account status." });
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Name",
      "Email",
      "Mobile",
      "Status",
      "DOB",
      "Gender",
      "College",
      "Course",
      "Branch",
      "Year/Semester",
      "Roll No",
      "City",
      "State",
      "Registered At",
      "Last Sign In",
      "Applied Exams",
      "Approved Exams",
      "Attempted Exams",
      "Best Rank",
      "Avg Accuracy %",
      "Verified Fees Paid (INR)",
    ];
    const rows = filtered.map((s) =>
      [
        s.name,
        s.email,
        s.mobile,
        s.isActive ? "Active" : "Disabled",
        s.dob ?? "",
        s.gender ?? "",
        s.college ?? "",
        s.course ?? "",
        s.branch ?? "",
        s.yearSemester ?? "",
        s.rollNo ?? "",
        s.city ?? "",
        s.state ?? "",
        s.createdAt,
        s.lastSignInAt ?? "",
        s.appliedCount,
        s.approvedCount,
        s.attemptedCount,
        s.bestRank ?? "",
        s.avgAccuracy ?? "",
        s.totalFeePaid,
      ]
        .map(escapeCsvCell)
        .join(",")
    );

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `students-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Student Stats KPI Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">Total Registered</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0B1221]">{students.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
          <p className="text-[11px] font-bold text-emerald-700">Active Students</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{activeCount}</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-sm">
          <p className="text-[11px] font-bold text-rose-700">Disabled Accounts</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700">{disabledCount}</p>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 shadow-sm">
          <p className="text-[11px] font-bold text-indigo-700">Applied for Exams</p>
          <p className="mt-1 text-2xl font-extrabold text-[#2B4EFF]">
            {appliedStudentsCount}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
          <p className="text-[11px] font-bold text-amber-700">Total Attempts</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">{totalAttemptsCount}</p>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            toast.type === "error"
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

      {/* Search, Filters & CSV Export */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#2B4EFF]">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0B1221]">
                Student Accounts & Full Report
              </h2>
              <p className="text-xs text-slate-500">
                Inspect every registered student, view full exam reports, or enable/disable
                accounts instantly.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, college..."
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none focus:border-[#2B4EFF]"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              { id: "ALL", label: `All (${students.length})` },
              { id: "ACTIVE", label: `Active (${activeCount})` },
              { id: "DISABLED", label: `Disabled (${disabledCount})` },
              { id: "APPLIED", label: `Applied (${appliedStudentsCount})` },
              { id: "NO_EXAM", label: `No Exam Yet (${students.length - appliedStudentsCount})` },
            ] as { id: StudentFilter; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === f.id
                  ? "bg-[#2B4EFF] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Students Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No students found matching your search or filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Student</th>
                  <th className="px-4 py-3.5">College / Course</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Exams</th>
                  <th className="px-4 py-3.5">Performance</th>
                  <th className="px-4 py-3.5">Fees Paid</th>
                  <th className="px-4 py-3.5">Joined / Last Login</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr
                    key={s.id}
                    className={`transition hover:bg-slate-50/70 ${
                      !s.isActive ? "bg-rose-50/20" : ""
                    }`}
                  >
                    <td className="px-5 py-4">
                      <p className="font-extrabold text-[#0B1221]">{s.name}</p>
                      <p className="text-[11px] text-slate-500">{s.email}</p>
                      <p className="font-mono text-[11px] text-slate-500">{s.mobile}</p>
                    </td>
                    <td className="px-4 py-4">
                      {s.college ? (
                        <>
                          <p className="font-semibold text-slate-800">{s.college}</p>
                          <p className="text-[11px] text-slate-500">
                            {[s.course, s.branch, s.rollNo].filter(Boolean).join(" • ")}
                          </p>
                        </>
                      ) : (
                        <span className="text-slate-400 italic">Profile incomplete</span>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      {s.isActive ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                          <Ban className="h-3 w-3" /> Disabled
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-slate-700">
                      <p>
                        Applied: <strong>{s.appliedCount}</strong>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {s.approvedCount} approved • {s.attemptedCount} attempted
                      </p>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      {s.bestRank !== null ? (
                        <>
                          <p className="font-bold text-amber-700">Best: #{s.bestRank}</p>
                          <p className="text-[11px] text-slate-500">
                            Avg Acc: {s.avgAccuracy}%
                          </p>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-4 font-extrabold text-[#0B1221] whitespace-nowrap">
                      {formatINR(s.totalFeePaid)}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-[11px] text-slate-500">
                      <p>Joined: {formatDateOnly(s.createdAt)}</p>
                      <p>
                        Login:{" "}
                        {s.lastSignInAt ? formatDateTime(s.lastSignInAt) : "Never"}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setReportTarget(s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" /> Report
                        </button>
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => toggleStatus(s, !s.isActive)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white transition disabled:opacity-50 ${
                            s.isActive
                              ? "bg-rose-600 hover:bg-rose-700"
                              : "bg-emerald-600 hover:bg-emerald-700"
                          }`}
                        >
                          {busyId === s.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : s.isActive ? (
                            <Ban className="h-3.5 w-3.5" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" />
                          )}
                          {s.isActive ? "Disable" : "Enable"}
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

      {/* FULL STUDENT REPORT MODAL */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/70 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-extrabold text-[#0B1221]">
                    {reportTarget.name}
                  </h2>
                  {reportTarget.isActive ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200">
                      Active Account
                    </span>
                  ) : (
                    <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 border border-rose-200">
                      Disabled Account
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {reportTarget.email} • {reportTarget.mobile} • Joined{" "}
                  {formatDateTime(reportTarget.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === reportTarget.id}
                  onClick={() => toggleStatus(reportTarget, !reportTarget.isActive)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50 ${
                    reportTarget.isActive
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {reportTarget.isActive ? "Disable Account" : "Enable Account"}
                </button>
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Profile Info Grid */}
            <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-3 lg:grid-cols-4">
              <InfoItem label="DOB" value={reportTarget.dob ?? "—"} />
              <InfoItem label="Gender" value={reportTarget.gender ?? "—"} />
              <InfoItem label="College" value={reportTarget.college ?? "—"} />
              <InfoItem label="Course" value={reportTarget.course ?? "—"} />
              <InfoItem label="Branch" value={reportTarget.branch ?? "—"} />
              <InfoItem label="Year / Sem" value={reportTarget.yearSemester ?? "—"} />
              <InfoItem label="Roll No." value={reportTarget.rollNo ?? "—"} />
              <InfoItem
                label="Location"
                value={
                  [reportTarget.city, reportTarget.state].filter(Boolean).join(", ") || "—"
                }
              />
            </div>

            {/* Summary KPIs */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <MiniStat label="Applied" value={reportTarget.appliedCount} />
              <MiniStat label="Approved" value={reportTarget.approvedCount} />
              <MiniStat label="Attempted" value={reportTarget.attemptedCount} />
              <MiniStat
                label="Best Rank"
                value={reportTarget.bestRank !== null ? `#${reportTarget.bestRank}` : "—"}
              />
              <MiniStat
                label="Verified Fees"
                value={formatINR(reportTarget.totalFeePaid)}
              />
            </div>

            {/* Exam-by-exam history */}
            <div className="mt-6">
              <h3 className="mb-3 text-sm font-extrabold text-[#0B1221]">
                Exam Applications & Scorecards ({reportTarget.registrations.length})
              </h3>
              {reportTarget.registrations.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  This student has not applied for any exam yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Reg. No.</th>
                        <th className="px-4 py-3">Exam</th>
                        <th className="px-4 py-3">Payment Status</th>
                        <th className="px-4 py-3">Fee / UTR</th>
                        <th className="px-4 py-3">Attempt</th>
                        <th className="px-4 py-3">Result / Rank</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportTarget.registrations.map((r) => {
                        const meta = getRegistrationStatusMeta(r.status);
                        return (
                          <tr key={r.id}>
                            <td className="px-4 py-3 font-mono font-bold text-[#2B4EFF]">
                              {r.regNo}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-bold text-[#0B1221]">{r.examTitle}</p>
                              <p className="font-mono text-[10px] text-slate-400">
                                {r.examCode}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.bg} ${meta.text} ${meta.border}`}
                              >
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              <strong>{formatINR(r.feeAmount)}</strong>
                              {r.utrNumber && (
                                <p className="font-mono text-[10px] text-slate-400">
                                  UTR: {r.utrNumber}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {r.attemptStatus ? (
                                <>
                                  <span className="font-semibold">
                                    {r.attemptStatus.replaceAll("_", " ")}
                                  </span>
                                  <p className="text-[10px] text-slate-400">
                                    Strikes: {r.tabSwitchCount}
                                  </p>
                                </>
                              ) : (
                                <span className="text-slate-400">Not attempted</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {r.rank !== null ? (
                                <div>
                                  <p className="font-extrabold text-emerald-700">
                                    Rank #{r.rank} ({r.score}/{r.totalMarks})
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {r.accuracy}% acc • {r.passed ? "Qualified" : "Not qualified"}
                                  </p>
                                </div>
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 font-semibold text-[#0B1221] break-words">{value}</p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 text-lg font-extrabold text-[#0B1221]">{value}</p>
    </div>
  );
}
