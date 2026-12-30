"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  GraduationCap,
  IndianRupee,
  Loader2,
  Radio,
  RefreshCw,
  Star,
  Users,
  Video,
} from "lucide-react";
import { formatINR } from "@/lib/format";

interface AnalyticsData {
  controlTower: {
    activeCourses: number;
    liveNowCount: number;
    liveNowSessions: Array<{ id: string; title: string }>;
    totalApprovedStudents: number;
    totalPendingApprovals: number;
    totalGrossRevenue: number;
    totalWalletUsed: number;
    totalPromoDiscount: number;
    totalNetUpiCollected: number;
    missingReplaysTotal: number;
  };
  batchHealth: Array<{
    courseId: string;
    code: string;
    title: string;
    status: string;
    teacherName: string;
    enrolledCount: number;
    pendingApprovals: number;
    syllabusPercent: number;
    classesHeld: number;
    replaysUploaded: number;
    missingReplays: number;
    avgAttendancePct: number;
    grossRevenue: number;
    walletUsed: number;
    promoDiscount: number;
    netUpiCollected: number;
  }>;
  teacherScorecard: Array<{
    teacherId: string;
    name: string;
    specialty: string;
    assignedCourses: number;
    totalStudents: number;
    classesConducted: number;
    teachingHours: number;
    avgRating: number | null;
    ratingCount: number;
  }>;
}

export function AdminCourseAnalyticsPanel() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/course-analytics", { cache: "no-store" });
      if (res.ok) setData((await res.json()) as AnalyticsData);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-6">
        <Loader2 className="h-5 w-5 animate-spin text-[#2B4EFF]" />
      </div>
    );
  }
  if (!data) return null;

  const ct = data.controlTower;

  return (
    <div className="space-y-4">
      {/* Control Tower Executive Strip */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#060B18] via-[#13214A] to-[#0B1221] p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-extrabold">
              <BarChart3 className="h-4 w-4 text-amber-400" />
              Course &amp; Teacher Control Tower
            </h3>
            <p className="text-[11px] text-slate-300">
              Real-time overview of live sessions, syllabus progress, missing replays, and batch revenue.
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold hover:bg-white/20"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-indigo-200">Active Batches</p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums">{ct.activeCourses}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-emerald-300">Approved Students</p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums">{ct.totalApprovedStudents}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-amber-300">Live Now</p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums">{ct.liveNowCount}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-rose-300">Missing Replays</p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums">{ct.missingReplaysTotal}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-cyan-300">Net UPI Revenue</p>
            <p className="mt-0.5 text-lg font-extrabold tabular-nums">{formatINR(ct.totalNetUpiCollected)}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3">
            <p className="text-[10px] font-bold uppercase text-slate-300">Wallet + Promos</p>
            <p className="mt-0.5 text-sm font-extrabold tabular-nums">
              {formatINR(ct.totalWalletUsed + ct.totalPromoDiscount)}
            </p>
          </div>
        </div>

        {ct.liveNowSessions.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-red-300">
              <Radio className="h-3.5 w-3.5 animate-pulse" /> Silent Observe:
            </span>
            {ct.liveNowSessions.map((s) => (
              <Link
                key={s.id}
                href={`/live/${s.id}`}
                className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-red-700"
              >
                <Video className="h-3 w-3" /> {s.title}
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Batch Health & Revenue Breakdown Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h4 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
            <IndianRupee className="h-3.5 w-3.5 text-emerald-600" />
            Batch Health, Syllabus %, Missing Replays &amp; Revenue
          </h4>
        </div>
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Batch</th>
              <th className="px-3 py-2.5">Teacher</th>
              <th className="px-3 py-2.5 text-center">Students</th>
              <th className="px-3 py-2.5 text-center">Syllabus</th>
              <th className="px-3 py-2.5 text-center">Attendance</th>
              <th className="px-3 py-2.5 text-center">Replays</th>
              <th className="px-4 py-2.5 text-right">Revenue (UPI / Wallet / Disc.)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.batchHealth.map((b) => (
              <tr key={b.courseId} className="hover:bg-slate-50/70">
                <td className="px-4 py-2.5">
                  <span className="font-mono text-[10px] font-extrabold text-[#2B4EFF]">{b.code}</span>
                  <p className="font-bold text-[#0B1221]">{b.title}</p>
                </td>
                <td className="px-3 py-2.5 text-slate-600">{b.teacherName}</td>
                <td className="px-3 py-2.5 text-center font-bold tabular-nums">
                  {b.enrolledCount}
                  {b.pendingApprovals > 0 && (
                    <span className="ml-1 rounded bg-amber-100 px-1.5 text-[9px] text-amber-800">
                      +{b.pendingApprovals} pending
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-center">
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-extrabold text-[#2B4EFF] tabular-nums">
                    {b.syllabusPercent}%
                  </span>
                </td>
                <td className="px-3 py-2.5 text-center font-bold tabular-nums">
                  {b.classesHeld > 0 ? `${b.avgAttendancePct}%` : "—"}
                </td>
                <td className="px-3 py-2.5 text-center tabular-nums">
                  {b.replaysUploaded}/{b.classesHeld}
                  {b.missingReplays > 0 && (
                    <span className="ml-1 inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 text-[9px] font-bold text-rose-700">
                      <AlertTriangle className="h-2.5 w-2.5" /> {b.missingReplays}
                    </span>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right text-[11px] font-bold tabular-nums">
                  <span className="text-emerald-700">{formatINR(b.netUpiCollected)}</span>
                  <span className="text-slate-400"> / {formatINR(b.walletUsed)} / {formatINR(b.promoDiscount)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Teacher Performance Scorecard */}
      {data.teacherScorecard.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h4 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
              <GraduationCap className="h-3.5 w-3.5 text-[#2B4EFF]" />
              Teacher Performance Scorecard
            </h4>
          </div>
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Teacher</th>
                <th className="px-3 py-2.5 text-center">Batches</th>
                <th className="px-3 py-2.5 text-center">Students</th>
                <th className="px-3 py-2.5 text-center">Classes Held</th>
                <th className="px-3 py-2.5 text-center">Hours</th>
                <th className="px-4 py-2.5 text-right">Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.teacherScorecard.map((t) => (
                <tr key={t.teacherId} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5">
                    <p className="font-bold text-[#0B1221]">{t.name}</p>
                    <p className="text-[10px] text-slate-500">{t.specialty}</p>
                  </td>
                  <td className="px-3 py-2.5 text-center font-bold tabular-nums">{t.assignedCourses}</td>
                  <td className="px-3 py-2.5 text-center font-bold tabular-nums">
                    <Users className="mr-1 inline h-3 w-3 text-emerald-600" />
                    {t.totalStudents}
                  </td>
                  <td className="px-3 py-2.5 text-center font-bold tabular-nums">{t.classesConducted}</td>
                  <td className="px-3 py-2.5 text-center font-bold tabular-nums">{t.teachingHours}h</td>
                  <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                    {t.avgRating !== null ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                        {t.avgRating} ({t.ratingCount})
                      </span>
                    ) : (
                      <span className="text-slate-400">No ratings yet</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
