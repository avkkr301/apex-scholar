"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GraduationCap, Loader2, LogIn } from "lucide-react";
import { Navbar, clearAuthCache } from "@/components/Navbar";

function getSafeNextPath(role: string): string {
  if (typeof window !== "undefined") {
    const next = new URLSearchParams(window.location.search).get("next");
    if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  }
  if (role === "admin") return "/admin";
  if (role === "teacher") return "/teacher";
  return "/dashboard";
}

export default function UnifiedLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // If already logged in, fetch FRESH role from server (never trust 15s nav cache!)
  useEffect(() => {
    let active = true;
    clearAuthCache();
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d?.user) return;
        router.replace(getSafeNextPath(String(d.user.role)));
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Invalid email or password.");
        return;
      }
      clearAuthCache();
      router.push(getSafeNextPath(data.user.role));
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FC]">
      <Navbar />

      <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-14">
        <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2B4EFF] text-white shadow-sm">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-center text-2xl font-extrabold text-[#0B1221]">
            Sign In
          </h1>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] py-3 text-sm font-bold text-white transition hover:bg-[#1E38CC] disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
              Sign In
            </button>
          </form>

          <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
            <p>
              New student?{" "}
              <Link href="/signup" className="font-bold text-[#2B4EFF] hover:underline">
                Sign Up
              </Link>
            </p>
            <p>
              Missed uploading payment screenshot?{" "}
              <Link href="/status" className="font-bold text-[#0B1221] hover:underline">
                Re-upload via Reg. No.
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
