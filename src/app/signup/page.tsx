"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  LayoutDashboard,
  Loader2,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Navbar, clearAuthCache, fetchCurrentUser } from "@/components/Navbar";
import { trackEvent } from "@/lib/analytics";

function SignupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectExamId = searchParams.get("examId") ?? "";
  const urlRefCode = (searchParams.get("ref") ?? "").trim().toUpperCase();
  const [refCode, setRefCode] = useState(urlRefCode);

  useEffect(() => {
    try {
      if (urlRefCode) {
        sessionStorage.setItem("apex_ref_code", urlRefCode);
        setRefCode(urlRefCode);
      } else {
        const saved = (sessionStorage.getItem("apex_ref_code") ?? "").trim().toUpperCase();
        if (saved) setRefCode(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, [urlRefCode]);

  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    mobile: "",
    password: "",
    confirmPassword: "",
  });

  useEffect(() => {
    let active = true;
    fetchCurrentUser().then((u) => {
      if (!active || !u) return;
      if (u.role === "admin") router.replace("/admin");
      else if (u.role === "student") {
        router.replace(
          redirectExamId
            ? `/dashboard?tab=exams&apply=${encodeURIComponent(redirectExamId)}`
            : "/dashboard"
        );
      }
    });
    return () => {
      active = false;
    };
  }, [router, redirectExamId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (form.password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (form.mobile.length !== 10) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          mobile: form.mobile,
          password: form.password,
          referralCode: refCode || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to create account. Please try again.");
        return;
      }

      clearAuthCache();
      try {
        sessionStorage.removeItem("apex_ref_code");
      } catch {
        // ignore
      }
      trackEvent("sign_up", { has_referral: Boolean(refCode) });
      const target = redirectExamId
        ? `/dashboard?tab=exams&apply=${encodeURIComponent(redirectExamId)}`
        : "/dashboard";
      router.push(target);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-[#0B1221]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
        </Link>

        <div className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
          {/* Left info panel */}
          <aside className="relative flex flex-col justify-between bg-[#060B18] p-7 text-white sm:p-10 lg:col-span-5">
            <div className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-[#2B4EFF]/30 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-amber-500/20 blur-3xl" />

            <div className="relative">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B4EFF] to-[#4F46E5] shadow-lg shadow-[#2B4EFF]/30">
                <GraduationCap className="h-6 w-6 text-white" />
              </div>
              <h1 className="mt-5 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
                Student Sign Up
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Create your free account with just your basic details. No exam selection or payment
                required right now.
              </p>

              <ul className="mt-8 space-y-4">
                {[
                  {
                    icon: LayoutDashboard,
                    title: "One Unified Student Dashboard",
                    desc: "Browse all upcoming exams and apply anytime with one click.",
                  },
                  {
                    icon: UserCheck,
                    title: "Manage Your Academic Profile",
                    desc: "Complete your college, course, roll number, and city details later.",
                  },
                  {
                    icon: ShieldCheck,
                    title: "Track Applications & Payments",
                    desc: "Upload UPI proof, track approval status, and launch live exams.",
                  },
                  {
                    icon: Award,
                    title: "Exam History & Scorecards",
                    desc: "Keep permanent exam-wise ranks, stats, and full answer keys.",
                  },
                ].map((item) => (
                  <li key={item.title} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-amber-300">
                      <item.icon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-white">{item.title}</p>
                      <p className="text-xs leading-relaxed text-slate-400">{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mt-8 flex items-center gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              Free account creation • Apply only to exams you choose
            </div>
          </aside>

          {/* Right signup form */}
          <section className="p-7 sm:p-10 lg:col-span-7">
            <div className="mb-6">
              <h2 className="text-xl font-extrabold text-[#0B1221]">Basic Student Details</h2>
              <p className="mt-1 text-xs text-slate-500">
                Enter your name, email, mobile number, and create a password to get started.
              </p>
              {refCode && (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
                  <span>
                    Referral code <span className="font-mono">{refCode}</span> applied!
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRefCode("");
                      try {
                        sessionStorage.removeItem("apex_ref_code");
                      } catch {
                        // ignore
                      }
                    }}
                    className="text-[11px] font-semibold text-emerald-700 underline hover:text-emerald-900"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="student@college.edu"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Mobile Number (10 digits) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    autoComplete="tel"
                    inputMode="numeric"
                    value={form.mobile}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        mobile: e.target.value.replace(/\D/g, "").slice(0, 10),
                      }))
                    }
                    placeholder="9876543210"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Confirm Password <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, confirmPassword: e.target.value }))
                    }
                    placeholder="Re-enter password"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] px-6 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#1E38CC] disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Creating Your Account...
                  </>
                ) : (
                  <>
                    Sign Up Free
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-5 text-xs text-slate-500">
              <p>
                Already have an account?{" "}
                <Link href="/login" className="font-bold text-[#2B4EFF] hover:underline">
                  Sign In
                </Link>
              </p>
              <p>
                Track payment proof?{" "}
                <Link href="/status" className="font-bold text-[#0B1221] hover:underline">
                  Status / Re-upload
                </Link>
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] text-sm font-semibold text-slate-600">
          Loading signup form...
        </div>
      }
    >
      <SignupContent />
    </Suspense>
  );
}
