"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, GraduationCap, Loader2, Save, X } from "lucide-react";
import { getMissingProfileFields } from "@/lib/profile";
import type { SafeUser } from "@/lib/types";

interface ProfileGateModalProps {
  user: SafeUser;
  targetExamTitle?: string | null;
  onClose: () => void;
  onSaved: (updatedUser: SafeUser) => void;
}

function toDateInputValue(raw?: string): string {
  if (!raw) return "";
  const match = raw.match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : "";
}

export function ProfileGateModal({
  user,
  targetExamTitle,
  onClose,
  onSaved,
}: ProfileGateModalProps) {
  const [form, setForm] = useState({
    name: user.name ?? "",
    mobile: user.mobile ?? "",
    dob: toDateInputValue(user.dob),
    gender: user.gender ?? "Male",
    college: user.college ?? "",
    course: user.course ?? "B.Tech",
    branch: user.branch ?? "",
    yearSemester: user.yearSemester ?? "1st Year / Sem 1-2",
    rollNo: user.rollNo ?? "",
    city: user.city ?? "",
    state: user.state ?? "",
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = getMissingProfileFields({ ...user, ...form });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^[0-9]{10}$/.test(form.mobile.trim())) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    if (!check.isComplete) {
      setError(`Please fill all required fields: ${check.missing.join(", ")}.`);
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
        setError(json.error ?? "Failed to save profile details.");
        return;
      }
      onSaved(json.user as SafeUser);
    } catch {
      setError("Network error while saving profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-[#2B4EFF]">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#0B1221]">
                Complete Your Student Profile First
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {targetExamTitle
                  ? `Complete all details below to apply for "${targetExamTitle}". You can update them anytime later in My Profile.`
                  : "All college and personal details are required before applying to any exam. You can update them anytime in My Profile."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 p-2 text-slate-500 hover:bg-slate-200"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live completion bar */}
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-700">
              Profile Completion: {check.completed}/{check.total} fields
            </span>
            <span className={check.isComplete ? "text-emerald-600" : "text-amber-600"}>
              {check.percent}%
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full transition-all duration-300 ${
                check.isComplete ? "bg-emerald-500" : "bg-amber-500"
              }`}
              style={{ width: `${check.percent}%` }}
            />
          </div>
          {!check.isComplete ? (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Remaining: {check.missing.join(", ")}
            </p>
          ) : (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              All required fields filled — click Save to continue!
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field
              label="Full Name *"
              value={form.name}
              onChange={(v) => setForm((f) => ({ ...f, name: v }))}
              placeholder="Full name as on college ID"
              required
            />
            <Field
              label="Mobile Number (10 digits) *"
              value={form.mobile}
              onChange={(v) =>
                setForm((f) => ({ ...f, mobile: v.replace(/\D/g, "").slice(0, 10) }))
              }
              placeholder="9876543210"
              required
            />
            <Field
              label="Date of Birth *"
              type="date"
              value={form.dob}
              onChange={(v) => setForm((f) => ({ ...f, dob: v }))}
              required
            />
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Gender *</label>
              <select
                value={form.gender}
                onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                required
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <Field
                label="College / University Name *"
                value={form.college}
                onChange={(v) => setForm((f) => ({ ...f, college: v }))}
                placeholder="e.g. IIT Bombay / MIT-WPU / Pune University"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Course / Degree *
              </label>
              <select
                value={form.course}
                onChange={(e) => setForm((f) => ({ ...f, course: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                required
              >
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

            <Field
              label="Branch / Stream *"
              value={form.branch}
              onChange={(v) => setForm((f) => ({ ...f, branch: v }))}
              placeholder="e.g. Computer Science"
              required
            />

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Current Year / Semester *
              </label>
              <select
                value={form.yearSemester}
                onChange={(e) => setForm((f) => ({ ...f, yearSemester: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                required
              >
                <option value="1st Year / Sem 1-2">1st Year / Sem 1-2</option>
                <option value="2nd Year / Sem 3-4">2nd Year / Sem 3-4</option>
                <option value="3rd Year / Sem 5-6">3rd Year / Sem 5-6</option>
                <option value="4th Year / Sem 7-8">4th Year / Sem 7-8</option>
                <option value="Postgraduate">Postgraduate</option>
                <option value="Recent Graduate">Recent Graduate</option>
              </select>
            </div>

            <Field
              label="Roll No. / Enrollment ID *"
              value={form.rollNo}
              onChange={(v) => setForm((f) => ({ ...f, rollNo: v }))}
              placeholder="e.g. BT23CSE042"
              required
            />

            <Field
              label="City *"
              value={form.city}
              onChange={(v) => setForm((f) => ({ ...f, city: v }))}
              placeholder="e.g. Pune"
              required
            />

            <Field
              label="State *"
              value={form.state}
              onChange={(v) => setForm((f) => ({ ...f, state: v }))}
              placeholder="e.g. Maharashtra"
              required
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Later
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1E38CC] disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  {targetExamTitle ? "Save Profile & Continue to Apply" : "Save Complete Profile"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-bold text-slate-700">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1221] outline-none focus:border-[#2B4EFF]"
      />
    </div>
  );
}
