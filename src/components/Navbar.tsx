"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GraduationCap, Menu, X } from "lucide-react";

interface NavbarUser {
  name: string;
  role: string;
}

interface NavbarProps {
  siteName?: string;
  transparent?: boolean;
  initialUser?: NavbarUser | null;
}

let cachedNavUser: { value: NavbarUser | null; expiresAt: number } | null = null;
let inflightNavUser: Promise<NavbarUser | null> | null = null;
const NAV_USER_TTL_MS = 15_000;

export function clearAuthCache() {
  cachedNavUser = null;
  inflightNavUser = null;
}

export function fetchCurrentUser(): Promise<NavbarUser | null> {
  const now = Date.now();
  if (cachedNavUser && cachedNavUser.expiresAt > now) {
    return Promise.resolve(cachedNavUser.value);
  }
  if (inflightNavUser) return inflightNavUser;

  inflightNavUser = fetch("/api/auth/me", { cache: "no-store" })
    .then((r) => r.json())
    .then((d) => {
      const value: NavbarUser | null = d.user
        ? { name: String(d.user.name), role: String(d.user.role) }
        : null;
      cachedNavUser = { value, expiresAt: Date.now() + NAV_USER_TTL_MS };
      return value;
    })
    .catch(() => null)
    .finally(() => {
      inflightNavUser = null;
    });

  return inflightNavUser;
}

export function Navbar({
  siteName = "Apex Scholar Arena",
  transparent = false,
  initialUser,
}: NavbarProps) {
  const [user, setUser] = useState<NavbarUser | null>(initialUser ?? null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (initialUser !== undefined) {
      cachedNavUser = { value: initialUser, expiresAt: Date.now() + NAV_USER_TTL_MS };
      return;
    }
    let active = true;
    fetchCurrentUser().then((u) => {
      if (active) setUser(u);
    });
    return () => {
      active = false;
    };
  }, [initialUser]);

  const linkClass = transparent
    ? "text-sm font-medium text-slate-200 hover:text-white transition"
    : "text-sm font-medium text-slate-600 hover:text-[#0B1221] transition";

  return (
    <header
      className={
        transparent
          ? "sticky top-0 z-40 border-b border-white/10 bg-[#0B1221]/90 backdrop-blur-md"
          : "sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md"
      }
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2B4EFF] to-[#1E38CC] text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="flex flex-col leading-tight">
            <span
              className={`text-sm font-extrabold tracking-tight sm:text-base ${
                transparent ? "text-white" : "text-[#0B1221]"
              }`}
            >
              {siteName}
            </span>
            <span
              className={`text-[10px] font-semibold uppercase tracking-wider ${
                transparent ? "text-amber-400" : "text-amber-600"
              }`}
            >
              Proctored Exams &amp; Analytics
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          <Link href="/#exams" className={linkClass}>
            Upcoming Exams
          </Link>
          <Link href="/#features" className={linkClass}>
            Benefits
          </Link>
          <Link href="/#rules" className={linkClass}>
            Fair Play Rules
          </Link>
          <Link href="/status" className={linkClass}>
            Track / Re-upload
          </Link>
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {user ? (
            <Link
              href={
                user.role === "admin"
                  ? "/admin"
                  : user.role === "teacher"
                    ? "/teacher"
                    : "/dashboard"
              }
              className="rounded-xl bg-[#2B4EFF] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1E38CC]"
            >
              {user.role === "admin"
                ? "Admin Portal"
                : user.role === "teacher"
                  ? "Teacher Portal"
                  : "My Dashboard"}
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                  transparent
                    ? "text-white hover:bg-white/10"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                Login
              </Link>
              <Link
                href="/signup"
                className="rounded-xl bg-[#2B4EFF] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1E38CC]"
              >
                Register Now
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl md:hidden ${
            transparent ? "text-white hover:bg-white/10" : "text-slate-700 hover:bg-slate-100"
          }`}
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          className={`border-t px-4 py-4 md:hidden ${
            transparent
              ? "border-white/10 bg-[#0B1221] text-white"
              : "border-slate-200 bg-white text-[#0B1221]"
          }`}
        >
          <div className="flex flex-col gap-3">
            <Link href="/#exams" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Upcoming Exams
            </Link>
            <Link href="/#features" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Benefits
            </Link>
            <Link href="/#rules" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Fair Play Rules
            </Link>
            <Link href="/status" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Track / Re-upload Screenshot
            </Link>
            <div className="mt-2 flex gap-2 border-t border-slate-500/20 pt-3">
              {user ? (
                <Link
                  href={
                    user.role === "admin"
                      ? "/admin"
                      : user.role === "teacher"
                        ? "/teacher"
                        : "/dashboard"
                  }
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-xl bg-[#2B4EFF] py-2.5 text-center text-sm font-semibold text-white"
                >
                  {user.role === "admin"
                    ? "Admin Portal"
                    : user.role === "teacher"
                      ? "Teacher Portal"
                      : "My Dashboard"}
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-center text-sm font-semibold text-slate-800"
                  >
                    Login
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-xl bg-[#2B4EFF] py-2.5 text-center text-sm font-semibold text-white"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
