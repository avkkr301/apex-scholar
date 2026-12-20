"use client";

import { useState } from "react";
import {
  CheckCircle2,
  GraduationCap,
  Loader2,
  Mail,
  MapPin,
  Save,
  User,
} from "lucide-react";
import type { SafeUser } from "@/lib/types";
import { formatDateOnly } from "@/lib/format";

interface ProfileTabProps {
  user: SafeUser;
  onUpdated: (user: SafeUser) => void;
}

export function getProfileCompletion(user: SafeUser): {
  completed: number;
  total: number;
  percent: number;
} {
  const fields = [
    user.name,
    user.mobile,
    user.dob,
    user.gender,
    user.college,
    user.course,
    user.branch,
    user.yearSemester,
    user.rollNo,
    user.city,
    user.state,
  ];
  const completed = fields.filter((v) => Boolean(v && String(v).trim())).length;
  const total = fields.length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}

function toDateInputValue(raw?: string): string {
  if (!raw) return "";
  const match = raw.match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : "";
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function ProfileTab({ user, onUpdated }: ProfileTabProps) {
  const [form, setForm] = useState({
    name: user.name ?? "",
    mobile: user.mobile ?? "",
    dob: toDateInputValue(user.dob),
    gender: user.gender ?? "",
    college: user.college ?? "",
    course: user.course ?? "",
    branch: user.branch ?? "",
    yearSemester: user.yearSemester ?? "",
    rollNo: user.rollNo ?? "",
    city: user.city ?? "",
    state: user.state ?? "",
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const completion = getProfileCompletion(user);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedAt(null);

    if (form.mobile.length !== 10) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to update profile.");
        return;
      }
      onUpdated(json.user);
      setSavedAt(new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }));
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Profile Summary Header Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B4EFF] to-[#4F46E5] text-xl font-extrabold text-white shadow-md shadow-[#2B4EFF]/20">
              {getInitials(user.name) || "S"}
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#0B1221]">{user.name}</h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" /> {user.email}
                </span>
                <span>•</span>
                <span>Joined {formatDateOnly(user.createdAt)}</span>
              </p>
              {user.college && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                  <GraduationCap className="h-3.5 w-3.5 text-[#2B4EFF]" />
                  {user.college}
                  {user.course ? ` • ${user.course}` : ""}
                  {user.branch ? ` (${user.branch})` : ""}
                </p>
              )}
            </div>
          </div>

          <div className="w-full max-w-xs rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-600">Profile Completion</span>
              <span
                className={
                  completion.percent === 100 ? "text-emerald-600" : "text-[#2B4EFF]"
                }
              >
                {completion.percent}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  completion.percent === 100 ? "bg-emerald-500" : "bg-[#2B4EFF]"
                }`}
                style={{ width: `${completion.percent}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              {completion.completed} of {completion.total} fields filled
              {completion.percent < 100
                ? " — complete your academic info for merit certificates."
                : " — your profile is complete!"}
            </p>
          </div>
        </div>
      </div>

      {/* Editable Form */}
      <form
        onSubmit={handleSave}
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-[#2B4EFF]">
            <User className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#0B1221]">Personal Information</h3>
            <p className="text-xs text-slate-500">
              Keep your name and mobile number up to date for exam communications and prizes.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Your full name"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Email Address <span className="font-normal text-slate-400">(Account ID)</span>
            </label>
            <input
              type="email"
              value={user.email}
              disabled
              className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Mobile Number (10 digits) <span className="text-rose-500">*</span>
            </label>
            <input
              type="tel"
              required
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

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Date of Birth</label>
            <input
              type="date"
              value={form.dob}
              onChange={(e) => setForm((f) => ({ ...f, dob: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Gender</label>
            <select
              value={form.gender}
              onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
            >
              <option value="">Select gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
              <option value="Prefer not to say">Prefer not to say</option>
            </select>
          </div>
        </div>

        {/* Academic Details */}
        <div className="mt-8 flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <GraduationCap className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#0B1221]">
              College & Academic Information
            </h3>
            <p className="text-xs text-slate-500">
              Used for topper spotlights, merit certificates, and student verification.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              College / University Name
            </label>
            <input
              type="text"
              value={form.college}
              onChange={(e) => setForm((f) => ({ ...f, college: e.target.value }))}
              placeholder="e.g. IIT Bombay / MIT-WPU / Pune University"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Course / Degree
            </label>
            <select
              value={form.course}
              onChange={(e) => setForm((f) => ({ ...f, course: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
            >
              <option value="">Select course</option>
              <option value="B.Tech">B.Tech / B.E.</option>
              <option value="BCA">BCA</option>
              <option value="B.Sc">B.Sc</option>
              <option value="B.Com">B.Com</option>
              <option value="BBA">BBA</option>
              <option value="M.Tech">M.Tech / M.E.</option>
              <option value="MCA">MCA</option>
              <option value="MBA">MBA</option>
              <option value="Other">Other Degree</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Branch / Stream
            </label>
            <input
              type="text"
              value={form.branch}
              onChange={(e) => setForm((f) => ({ ...f, branch: e.target.value }))}
              placeholder="e.g. Computer Science, Mechanical, Finance"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Current Year / Semester
            </label>
            <select
              value={form.yearSemester}
              onChange={(e) => setForm((f) => ({ ...f, yearSemester: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
            >
              <option value="">Select year / semester</option>
              <option value="1st Year / Sem 1-2">1st Year / Sem 1-2</option>
              <option value="2nd Year / Sem 3-4">2nd Year / Sem 3-4</option>
              <option value="3rd Year / Sem 5-6">3rd Year / Sem 5-6</option>
              <option value="4th Year / Sem 7-8">4th Year / Sem 7-8</option>
              <option value="Postgraduate">Postgraduate</option>
              <option value="Recent Graduate">Recent Graduate</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              College Roll No. / Enrollment ID
            </label>
            <input
              type="text"
              value={form.rollNo}
              onChange={(e) => setForm((f) => ({ ...f, rollNo: e.target.value }))}
              placeholder="e.g. BT23CSE042"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
            />
          </div>
        </div>

        {/* Location */}
        <div className="mt-8 flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <MapPin className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#0B1221]">Location</h3>
            <p className="text-xs text-slate-500">Your current city and state.</p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">City</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              placeholder="e.g. Pune"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">State</label>
            <input
              type="text"
              value={form.state}
              onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
              placeholder="e.g. Maharashtra"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
            />
          </div>
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {savedAt && (
          <div className="mt-6 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Profile saved successfully at {savedAt}.
          </div>
        )}

        <div className="mt-7 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1E38CC] disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Saving Profile...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" /> Save Profile Changes
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
