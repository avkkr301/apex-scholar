"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  History,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Search,
  Shuffle,
  Tag,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { csvEscape, formatDateTime, formatINR } from "@/lib/format";
import type { PromoCode, RegistrationStatus } from "@/lib/types";
import type { AdminExamRow } from "./AdminExamsTab";

interface PromoRedemptionRow {
  regId: string;
  regNo: string;
  promoCode: string;
  promoCodeId: string | null;
  studentName: string;
  studentEmail: string;
  studentMobile: string;
  college: string;
  examId: string;
  examCode: string;
  examTitle: string;
  originalFee: number;
  discountAmount: number;
  finalFee: number;
  status: RegistrationStatus;
  redeemedAt: string;
  registeredAt: string;
  updatedAt: string;
}

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getPromoStatus(p: PromoCode): {
  kind: "ACTIVE" | "DISABLED" | "EXPIRED_DATE" | "EXPIRED_LIMIT";
  label: string;
  cls: string;
} {
  if (!p.isActive) {
    return {
      kind: "DISABLED",
      label: "Disabled",
      cls: "border-slate-300 bg-slate-100 text-slate-600",
    };
  }
  if (p.expiresAt && new Date(p.expiresAt).getTime() <= Date.now()) {
    return {
      kind: "EXPIRED_DATE",
      label: "Expired (Date)",
      cls: "border-rose-200 bg-rose-50 text-rose-700",
    };
  }
  if (p.maxUses !== null && p.maxUses !== undefined && p.usedCount >= p.maxUses) {
    return {
      kind: "EXPIRED_LIMIT",
      label: "Limit Reached",
      cls: "border-amber-200 bg-amber-50 text-amber-800",
    };
  }
  return {
    kind: "ACTIVE",
    label: "Active",
    cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
  };
}

function generateRandomCode(prefix = "SCHOLAR"): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}${out}`;
}

export function AdminPromoCodesTab({ exams }: { exams: AdminExamRow[] }) {
  const [codes, setCodes] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [examFilter, setExamFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "DISABLED" | "EXPIRED">("ALL");
  const [viewMode, setViewMode] = useState<"codes" | "redemptions">("codes");

  const [redemptions, setRedemptions] = useState<PromoRedemptionRow[]>([]);
  const [loadingRedemptions, setLoadingRedemptions] = useState(false);
  const [redemptionSearch, setRedemptionSearch] = useState("");
  const [redemptionCodeFilter, setRedemptionCodeFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PromoCode | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [form, setForm] = useState({
    code: "",
    examId: "",
    discountPercent: 50,
    maxUses: "",
    expiresAt: "",
    isActive: true,
    description: "",
  });

  const loadCodes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/promo-codes", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to load promo codes.");
        return;
      }
      setCodes(json.promoCodes ?? []);
    } catch {
      setError("Network error while loading promo codes.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRedemptions = useCallback(async () => {
    setLoadingRedemptions(true);
    try {
      const res = await fetch("/api/admin/promo-codes/redemptions", { cache: "no-store" });
      const json = await res.json();
      if (res.ok) {
        setRedemptions(json.redemptions ?? []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingRedemptions(false);
    }
  }, []);

  useEffect(() => {
    loadCodes();
    loadRedemptions();
  }, [loadCodes, loadRedemptions]);

  const openRedemptionsForCode = (code: string) => {
    setRedemptionCodeFilter(code.toUpperCase());
    setRedemptionSearch("");
    setViewMode("redemptions");
    loadRedemptions();
  };

  const handleExportRedemptionsCsv = (rows: PromoRedemptionRow[]) => {
    if (rows.length === 0) return;
    const headers = [
      "Timestamp",
      "Promo Code",
      "Reg No",
      "Student Name",
      "Email",
      "Mobile",
      "College",
      "Exam Code",
      "Exam Title",
      "Original Fee (INR)",
      "Discount (INR)",
      "Final Fee (INR)",
      "Status",
    ];
    const dataRows = rows.map((r) => [
      formatDateTime(r.redeemedAt),
      r.promoCode,
      r.regNo,
      r.studentName,
      r.studentEmail,
      r.studentMobile,
      r.college,
      r.examCode,
      r.examTitle,
      r.originalFee,
      r.discountAmount,
      r.finalFee,
      r.status,
    ]);
    const csv = [headers, ...dataRows].map((row) => row.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `promo-redemptions-${redemptionCodeFilter === "ALL" ? "all" : redemptionCodeFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openCreate = (presetExamId = "") => {
    setEditingId(null);
    setError(null);
    setMessage(null);
    setForm({
      code: "",
      examId: presetExamId,
      discountPercent: 50,
      maxUses: "",
      expiresAt: "",
      isActive: true,
      description: "",
    });
    setModalOpen(true);
  };

  const openEdit = (p: PromoCode) => {
    setEditingId(p.id);
    setError(null);
    setMessage(null);
    setForm({
      code: p.code,
      examId: p.examId ?? "",
      discountPercent: p.discountPercent,
      maxUses: p.maxUses !== null && p.maxUses !== undefined ? String(p.maxUses) : "",
      expiresAt: toDatetimeLocal(p.expiresAt),
      isActive: p.isActive,
      description: p.description ?? "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        examId: form.examId || null,
        discountPercent: Number(form.discountPercent),
        maxUses: form.maxUses.trim() ? Number(form.maxUses) : null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
        isActive: form.isActive,
        description: form.description.trim() || null,
      };
      const res = await fetch(
        editingId ? `/api/admin/promo-codes/${editingId}` : "/api/admin/promo-codes",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to save promo code.");
        return;
      }
      setModalOpen(false);
      setMessage(
        editingId
          ? `Promo code ${payload.code} updated!`
          : `Promo code ${payload.code} created and ready to use!`
      );
      await loadCodes();
    } catch {
      setError("Network error while saving promo code.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: PromoCode) => {
    setBusyId(p.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/promo-codes/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !p.isActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to update promo code.");
        return;
      }
      setCodes((prev) => prev.map((x) => (x.id === p.id ? json.promoCode : x)));
      setMessage(
        `Promo code ${p.code} ${!p.isActive ? "enabled" : "disabled"}.`
      );
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/promo-codes/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error ?? "Failed to delete promo code.");
        return;
      }
      setCodes((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      setMessage(`Deleted promo code ${deleteTarget.code}.`);
      setDeleteTarget(null);
    } finally {
      setBusyId(null);
    }
  };

  const copyCode = async (p: PromoCode) => {
    try {
      await navigator.clipboard.writeText(p.code);
      setCopiedId(p.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const examMap = new Map(exams.map((e) => [e.id, e]));

  const stats = codes.reduce(
    (acc, p) => {
      const st = getPromoStatus(p);
      acc.total += 1;
      acc.redemptions += p.usedCount;
      if (st.kind === "ACTIVE") acc.active += 1;
      else if (st.kind === "DISABLED") acc.disabled += 1;
      else acc.expired += 1;
      return acc;
    },
    { total: 0, active: 0, disabled: 0, expired: 0, redemptions: 0 }
  );

  const filtered = codes.filter((p) => {
    if (examFilter === "GLOBAL" && p.examId) return false;
    if (examFilter !== "ALL" && examFilter !== "GLOBAL" && p.examId !== examFilter) return false;
    const st = getPromoStatus(p);
    if (statusFilter === "ACTIVE" && st.kind !== "ACTIVE") return false;
    if (statusFilter === "DISABLED" && st.kind !== "DISABLED") return false;
    if (statusFilter === "EXPIRED" && st.kind !== "EXPIRED_DATE" && st.kind !== "EXPIRED_LIMIT") {
      return false;
    }
    return true;
  });

  const filteredRedemptions = redemptions.filter((r) => {
    if (redemptionCodeFilter !== "ALL" && r.promoCode !== redemptionCodeFilter) return false;
    if (examFilter !== "ALL" && examFilter !== "GLOBAL" && r.examId !== examFilter) return false;
    const q = redemptionSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      r.promoCode.toLowerCase().includes(q) ||
      r.regNo.toLowerCase().includes(q) ||
      r.studentName.toLowerCase().includes(q) ||
      r.studentEmail.toLowerCase().includes(q) ||
      r.studentMobile.toLowerCase().includes(q) ||
      r.college.toLowerCase().includes(q) ||
      r.examCode.toLowerCase().includes(q) ||
      r.examTitle.toLowerCase().includes(q)
    );
  });

  const filteredDiscountTotal = Number(
    filteredRedemptions.reduce((sum, r) => sum + (r.discountAmount || 0), 0).toFixed(2)
  );

  const selectedPreviewExam = form.examId ? examMap.get(form.examId) : exams[0];
  const previewBaseFee = selectedPreviewExam?.fee ?? 199;
  const previewFinal =
    form.discountPercent >= 100
      ? 0
      : Math.max(0, Number((previewBaseFee - (previewBaseFee * form.discountPercent) / 100).toFixed(2)));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#0B1221]">
            Promo Codes &amp; Discount Manager
          </h2>
          <p className="text-xs text-slate-500">
            Create % discount codes per exam or globally. <strong>100% codes auto-enroll students instantly</strong> with zero payment proof needed.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading || loadingRedemptions}
            onClick={() => {
              loadCodes();
              loadRedemptions();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading || loadingRedemptions ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => openCreate(examFilter !== "ALL" && examFilter !== "GLOBAL" ? examFilter : "")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1E38CC]"
          >
            <Plus className="h-4 w-4" /> Create Promo Code
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Codes</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0B1221]">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Active</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{stats.active}</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Expired / Max</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700">{stats.expired}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Disabled</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-600">{stats.disabled}</p>
        </div>
        <div className="col-span-2 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 shadow-sm sm:col-span-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#2B4EFF]">Total Uses</p>
          <p className="mt-1 text-2xl font-extrabold text-[#2B4EFF]">{stats.redemptions}</p>
        </div>
      </div>

      {/* View Mode Switcher: Promo Codes vs Redemptions Log */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setViewMode("codes")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              viewMode === "codes"
                ? "bg-white text-[#0B1221] shadow-sm"
                : "text-slate-600 hover:text-[#0B1221]"
            }`}
          >
            <Tag className="h-3.5 w-3.5" /> Promo Codes ({codes.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode("redemptions");
              loadRedemptions();
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              viewMode === "redemptions"
                ? "bg-white text-[#0B1221] shadow-sm"
                : "text-slate-600 hover:text-[#0B1221]"
            }`}
          >
            <History className="h-3.5 w-3.5" /> Redemptions Log ({redemptions.length})
          </button>
        </div>

        {viewMode === "redemptions" && (
          <button
            type="button"
            disabled={filteredRedemptions.length === 0}
            onClick={() => handleExportRedemptionsCsv(filteredRedemptions)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        )}
      </div>

      {/* Filters */}
      {viewMode === "codes" ? (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-bold text-slate-600">Exam Filter:</label>
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1221]"
          >
            <option value="ALL">All Exams &amp; Global</option>
            <option value="GLOBAL">Global Only (All Exams)</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.code} — {ex.title} ({codes.filter((c) => c.examId === ex.id && getPromoStatus(c).kind === "ACTIVE").length} active)
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "ACTIVE", "EXPIRED", "DISABLED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                statusFilter === st
                  ? "bg-[#0B1221] text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {st === "ALL" ? "All" : st === "ACTIVE" ? "Active" : st === "EXPIRED" ? "Expired / Max" : "Disabled"}
            </button>
          ))}
        </div>
      </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={redemptionSearch}
              onChange={(e) => setRedemptionSearch(e.target.value)}
              placeholder="Search student, email, Reg No, code..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#2B4EFF]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={redemptionCodeFilter}
              onChange={(e) => setRedemptionCodeFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-bold text-[#0B1221]"
            >
              <option value="ALL">All Promo Codes</option>
              {Array.from(
                new Set([
                  ...codes.map((c) => c.code),
                  ...redemptions.map((r) => r.promoCode),
                ])
              )
                .filter(Boolean)
                .sort()
                .map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
            </select>

            <select
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1221]"
            >
              <option value="ALL">All Exams</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.code} — {ex.title}
                </option>
              ))}
            </select>

            <span className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800">
              Total Discount: {formatINR(filteredDiscountTotal)}
            </span>
          </div>
        </div>
      )}

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
          {error}
        </div>
      )}

      {/* Codes List OR Redemptions History Table */}
      {viewMode === "redemptions" ? (
        loadingRedemptions && redemptions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#2B4EFF]" />
            Loading redemption history...
          </div>
        ) : filteredRedemptions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Users className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-bold text-[#0B1221]">No promo redemptions yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Whenever a student applies a promo code, their name, exam, discount, and exact
              timestamp will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Promo Code</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Reg. No. &amp; Exam</th>
                    <th className="px-4 py-3">Fee Breakdown</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRedemptions.map((r) => (
                    <tr key={r.regId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top whitespace-nowrap font-mono text-[11px] text-slate-600">
                        {formatDateTime(r.redeemedAt)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#2B4EFF]">
                          <Tag className="h-3 w-3" />
                          {r.promoCode}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-bold text-[#0B1221]">{r.studentName}</p>
                        <p className="text-[11px] text-slate-500">
                          {r.studentEmail}
                          {r.studentMobile ? ` • ${r.studentMobile}` : ""}
                        </p>
                        <p className="text-[10px] text-slate-400">{r.college}</p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-mono font-extrabold text-[#2B4EFF]">{r.regNo}</p>
                        <p className="font-semibold text-[#0B1221]">{r.examCode}</p>
                        <p className="max-w-[180px] truncate text-[10px] text-slate-500">
                          {r.examTitle}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <p className="text-[11px] text-slate-400 line-through">
                          {formatINR(r.originalFee)}
                        </p>
                        <p className="text-[11px] font-bold text-emerald-700">
                          −{formatINR(r.discountAmount)}
                        </p>
                        <p className="font-mono text-xs font-extrabold text-[#0B1221]">
                          {r.finalFee === 0 ? "FREE (₹0)" : formatINR(r.finalFee)}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                            r.status === "APPROVED"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : r.status === "PENDING_APPROVAL"
                                ? "border-amber-200 bg-amber-50 text-amber-800"
                                : r.status === "REJECTED"
                                  ? "border-rose-200 bg-rose-50 text-rose-700"
                                  : "border-slate-200 bg-slate-100 text-slate-600"
                          }`}
                        >
                          {r.status === "APPROVED" && r.finalFee === 0
                            ? "Direct Enrolled (Free)"
                            : r.status === "APPROVED"
                              ? "Approved"
                              : r.status === "PENDING_APPROVAL"
                                ? "Pending Proof"
                                : r.status === "REJECTED"
                                  ? "Rejected"
                                  : "Awaiting Proof"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : loading && codes.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#2B4EFF]" />
          Loading promo codes...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Tag className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-[#0B1221]">No promo codes found</p>
          <p className="mt-1 text-xs text-slate-500">
            Click <strong>Create Promo Code</strong> to release a discount or 100% free access code.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((p) => {
            const st = getPromoStatus(p);
            const linkedExam = p.examId ? examMap.get(p.examId) : null;
            const usagePct =
              p.maxUses && p.maxUses > 0 ? Math.min(100, Math.round((p.usedCount / p.maxUses) * 100)) : 0;
            const isFullFree = p.discountPercent >= 100;

            return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1 font-mono text-sm font-extrabold text-[#2B4EFF]">
                        <Tag className="h-3.5 w-3.5" />
                        {p.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyCode(p)}
                        className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-200"
                      >
                        <Copy className="mr-0.5 inline h-3 w-3" />
                        {copiedId === p.id ? "Copied" : "Copy"}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                          isFullFree
                            ? "bg-emerald-600 text-white"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {isFullFree ? "100% FREE" : `${p.discountPercent}% OFF`}
                      </span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    <p>
                      <strong>Applies to:</strong>{" "}
                      {linkedExam ? (
                        <span className="font-bold text-[#0B1221]">
                          {linkedExam.code} — {linkedExam.title}
                        </span>
                      ) : (
                        <span className="font-bold text-indigo-700">All Exams (Global)</span>
                      )}
                    </p>
                    <p>
                      <strong>Expiry:</strong>{" "}
                      {p.expiresAt ? formatDateTime(p.expiresAt) : "No expiry date"}
                    </p>
                    {p.description && <p className="text-slate-500">{p.description}</p>}
                  </div>

                  {/* Usage progress */}
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-500">Redemptions</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[#0B1221]">
                          {p.usedCount} / {p.maxUses ? p.maxUses : "∞ Unlimited"}
                        </span>
                        {p.usedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => openRedemptionsForCode(p.code)}
                            className="inline-flex items-center gap-0.5 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-extrabold text-[#2B4EFF] hover:bg-indigo-100"
                          >
                            Who Used →
                          </button>
                        )}
                      </div>
                    </div>
                    {p.maxUses ? (
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${
                            usagePct >= 100
                              ? "bg-rose-500"
                              : usagePct >= 80
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                          }`}
                          style={{ width: `${usagePct}%` }}
                        />
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => toggleActive(p)}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                      p.isActive
                        ? "border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                        : "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {p.isActive ? "Disable" : "Enable"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-[#0B1221]">
                {editingId ? "Edit Promo Code" : "Create New Promo Code"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Promo Code *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={30}
                    value={form.code}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
                      }))
                    }
                    placeholder="e.g. FREE100 or SAVE50"
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm font-extrabold uppercase outline-none focus:border-[#2B4EFF]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        code: generateRandomCode(f.discountPercent >= 100 ? "FREE" : "DISC"),
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <Shuffle className="h-3.5 w-3.5" /> Random
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Exam Scope *
                </label>
                <select
                  value={form.examId}
                  onChange={(e) => setForm((f) => ({ ...f, examId: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0B1221]"
                >
                  <option value="">All Exams (Global Promo Code)</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.code} — {ex.title} ({formatINR(ex.fee)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-emerald-950">
                    Discount Percentage (%) *
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[25, 50, 75, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, discountPercent: pct }))}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                          Number(form.discountPercent) === pct
                            ? pct === 100
                              ? "bg-emerald-600 text-white"
                              : "bg-[#2B4EFF] text-white"
                            : "border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100"
                        }`}
                      >
                        {pct === 100 ? "100% FREE" : `${pct}%`}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  min={1}
                  max={100}
                  step="0.5"
                  required
                  value={form.discountPercent}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      discountPercent: Math.min(100, Math.max(0.5, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 font-mono text-sm font-extrabold text-[#0B1221]"
                />
                <p className="text-[11px] font-semibold text-emerald-900">
                  Preview ({selectedPreviewExam ? selectedPreviewExam.code : "Sample"} {formatINR(previewBaseFee)}):{" "}
                  {form.discountPercent >= 100 ? (
                    <span className="font-extrabold text-emerald-700">
                      ₹0 — Direct Enrollment (No payment screenshot needed!)
                    </span>
                  ) : (
                    <span>
                      Student pays <strong>{formatINR(previewFinal)}</strong> only
                    </span>
                  )}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Max Users Limit <span className="font-normal text-slate-400">(Blank = unlimited)</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.maxUses}
                    onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))}
                    placeholder="e.g. 50"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Expiry Date &amp; Time <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={form.expiresAt}
                    onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Note / Description <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="e.g. College partner special offer"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="h-4 w-4 accent-emerald-600"
                />
                Promo code is Active immediately
              </label>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingId ? "Update Promo Code" : "Create Promo Code"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirm modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#0B1221]">Delete Promo Code?</h3>
            <p className="mt-2 text-xs text-slate-600">
              Permanently delete <strong className="font-mono">{deleteTarget.code}</strong>? Past
              registrations that already used this code will keep their discount record safely.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={confirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {busyId === deleteTarget.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
