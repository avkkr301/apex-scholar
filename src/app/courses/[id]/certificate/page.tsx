"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Award, CheckCircle2, Loader2, Printer } from "lucide-react";

interface CertData {
  certId: string;
  studentName: string;
  college: string;
  courseTitle: string;
  courseCode: string;
  subject: string;
  teacherName: string;
  enrollmentNo: string;
  attendedCount: number;
  totalSessions: number;
  attendancePercent: number;
  issuedAt: string;
}

export default function CourseCertificatePage() {
  const params = useParams<{ id: string }>();
  const courseId = params?.id;
  const [cert, setCert] = useState<CertData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!courseId) return;
    fetch(`/api/courses/${courseId}/certificate`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error ?? "Unable to load certificate.");
        return json.certificate as CertData;
      })
      .then(setCert)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load certificate."))
      .finally(() => setLoading(false));
  }, [courseId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="h-7 w-7 animate-spin text-[#2B4EFF]" />
      </div>
    );
  }

  if (error || !cert) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#F8FAFC] p-6 text-center">
        <p className="text-sm font-bold text-rose-600">{error ?? "Certificate unavailable."}</p>
        <Link
          href="/dashboard?tab=live-classes"
          className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Live Classes
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] px-4 py-8">
      <div className="mx-auto mb-5 flex max-w-4xl items-center justify-between print:hidden">
        <Link
          href="/dashboard?tab=live-classes"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#1E38CC]"
        >
          <Printer className="h-4 w-4" /> Print / Save PDF Certificate
        </button>
      </div>

      <div className="mx-auto max-w-4xl overflow-hidden rounded-3xl border-4 border-[#0B1221] bg-white p-8 shadow-2xl sm:p-14 print:rounded-none print:shadow-none">
        <div className="rounded-2xl border-2 border-amber-400/80 p-6 text-center sm:p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2B4EFF] text-white shadow-md">
            <Award className="h-8 w-8" />
          </div>
          <p className="mt-4 text-xs font-extrabold uppercase tracking-[0.22em] text-[#2B4EFF]">
            Apex Scholar Arena
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1221] sm:text-4xl">
            Certificate of Participation
          </h1>
          <p className="mt-4 text-sm text-slate-500">This certifies that</p>
          <p className="mt-2 text-2xl font-extrabold text-[#0B1221] sm:text-3xl">
            {cert.studentName}
          </p>
          {cert.college && <p className="mt-1 text-xs font-semibold text-slate-500">{cert.college}</p>}

          <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-slate-600">
            has successfully enrolled in and actively participated in the live interactive batch{" "}
            <strong className="text-[#0B1221]">{cert.courseTitle}</strong> ({cert.courseCode}) —{" "}
            {cert.subject}, guided by <strong>{cert.teacherName}</strong>.
          </p>

          <div className="mx-auto mt-6 grid max-w-lg grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-500">Attendance</p>
              <p className="mt-0.5 text-base font-extrabold text-emerald-700">
                {cert.attendancePercent}%
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-500">Sessions</p>
              <p className="mt-0.5 text-base font-extrabold text-[#0B1221]">
                {cert.attendedCount}/{cert.totalSessions || 1}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-500">Enrollment</p>
              <p className="mt-0.5 font-mono text-xs font-extrabold text-[#2B4EFF]">
                {cert.enrollmentNo}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-slate-200 pt-5 text-xs text-slate-500 sm:flex-row">
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> Verified ID: {cert.certId}
            </span>
            <span>
              Issued:{" "}
              {new Date(cert.issuedAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
