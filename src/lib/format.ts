import type { ExamStatus, RegistrationStatus } from "./types";

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Compact Indian currency formatting for narrow sidebar badges & pills.
 * Keeps full precision under ₹10,000 and scales cleanly for 5+ digits (e.g., ₹12.5K, ₹1.2L).
 */
export function formatCompactINR(amount: number): string {
  const n = Math.floor(Number(amount) || 0);
  if (n < 10_000) return `₹${n.toLocaleString("en-IN")}`;
  if (n < 1_00_000) {
    const k = n / 1000;
    return `₹${Number.isInteger(k) ? k : k.toFixed(1).replace(/\.0$/, "")}K`;
  }
  if (n < 1_00_00_000) {
    const l = n / 1_00_000;
    return `₹${Number.isInteger(l) ? l : l.toFixed(1).replace(/\.0$/, "")}L`;
  }
  const cr = n / 1_00_00_000;
  return `₹${Number.isInteger(cr) ? cr : cr.toFixed(1).replace(/\.0$/, "")}Cr`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function formatDateOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatTimeTaken(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

export function getRegistrationStatusMeta(status: RegistrationStatus): {
  label: string;
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case "APPROVED":
      return {
        label: "Approved",
        bg: "bg-emerald-50",
        text: "text-emerald-700",
        border: "border-emerald-200",
      };
    case "PENDING_APPROVAL":
      return {
        label: "Pending Verification",
        bg: "bg-amber-50",
        text: "text-amber-700",
        border: "border-amber-200",
      };
    case "REJECTED":
      return {
        label: "Rejected — Re-upload",
        bg: "bg-rose-50",
        text: "text-rose-700",
        border: "border-rose-200",
      };
    case "AWAITING_SCREENSHOT":
    default:
      return {
        label: "Screenshot Pending",
        bg: "bg-blue-50",
        text: "text-blue-700",
        border: "border-blue-200",
      };
  }
}

export function getExamStatusMeta(status: ExamStatus): {
  label: string;
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case "LIVE":
      return {
        label: "LIVE NOW",
        bg: "bg-emerald-50",
        text: "text-emerald-700",
        border: "border-emerald-300",
      };
    case "UPCOMING":
      return {
        label: "Upcoming",
        bg: "bg-indigo-50",
        text: "text-indigo-700",
        border: "border-indigo-200",
      };
    case "COMPLETED":
      return {
        label: "Completed",
        bg: "bg-slate-100",
        text: "text-slate-700",
        border: "border-slate-300",
      };
    case "ARCHIVED":
    default:
      return {
        label: "Archived",
        bg: "bg-zinc-100",
        text: "text-zinc-500",
        border: "border-zinc-200",
      };
  }
}

export function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
