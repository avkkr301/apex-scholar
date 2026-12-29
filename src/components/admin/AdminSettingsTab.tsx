"use client";

import { useState } from "react";
import { CheckCircle2, Download, Loader2, QrCode, RefreshCw, Save } from "lucide-react";
import { formatINR } from "@/lib/format";
import type { SiteSettings } from "@/lib/types";
import type { AdminExamRow } from "./AdminExamsTab";

interface AdminSettingsTabProps {
  settings: SiteSettings;
  exams: AdminExamRow[];
  upiPreview: { uri: string; qrDataUrl: string };
  onSaved: () => void;
}

export function AdminSettingsTab({
  settings,
  exams,
  upiPreview,
  onSaved,
}: AdminSettingsTabProps) {
  const [form, setForm] = useState({
    siteName: settings.siteName,
    tagline: settings.tagline,
    announcement: settings.announcement,
    heroTitle: settings.heroTitle,
    heroSubtitle: settings.heroSubtitle,
    topperPrizeAmount: settings.topperPrizeAmount,
    prizeDescription: settings.prizeDescription,
    upiId: settings.upiId,
    upiPayeeName: settings.upiPayeeName,
    upiNotePrefix: settings.upiNotePrefix,
    upiAmountMode: (settings.upiAmountMode ?? "EXAM_AUTO") as "EXAM_AUTO" | "CUSTOM",
    upiCustomAmount: settings.upiCustomAmount ?? 0,
    contactPhone: settings.contactPhone,
    defaultMaxTabSwitches: settings.defaultMaxTabSwitches,
    minRedemptionAmount: settings.minRedemptionAmount ?? 1,
    maxRedemptionAmount: settings.maxRedemptionAmount ?? 50000,
    maxDailyRedemptions: settings.maxDailyRedemptions ?? 3,
    upiChangeCooldownHours: settings.upiChangeCooldownHours ?? 24,
    rulesText: settings.rules.join("\n"),
  });

  const [selectedPreviewExamId, setSelectedPreviewExamId] = useState<string>(exams[0]?.id ?? "");
  const [previewQr, setPreviewQr] = useState(upiPreview.qrDataUrl);
  const [previewUri, setPreviewUri] = useState(upiPreview.uri);
  const [previewAmount, setPreviewAmount] = useState<number>(
    settings.upiAmountMode === "CUSTOM" ? settings.upiCustomAmount ?? 0 : 0
  );
  const [refreshingQr, setRefreshingQr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedExam = exams.find((e) => e.id === selectedPreviewExamId);

  const regenerateLivePreview = async (
    overrides?: Partial<{
      upiId: string;
      payeeName: string;
      mode: "EXAM_AUTO" | "CUSTOM";
      examId: string;
      customAmount: number;
      notePrefix: string;
    }>
  ) => {
    const upiId = (overrides?.upiId ?? form.upiId).trim();
    const payeeName = (overrides?.payeeName ?? form.upiPayeeName).trim();
    const mode = overrides?.mode ?? form.upiAmountMode;
    const examId = overrides?.examId ?? selectedPreviewExamId;
    const customAmount = overrides?.customAmount ?? form.upiCustomAmount;
    const notePrefix = (overrides?.notePrefix ?? form.upiNotePrefix).trim();

    const examForPreview = exams.find((e) => e.id === examId);
    const resolvedAmount =
      mode === "EXAM_AUTO" ? examForPreview?.fee ?? 0 : Math.max(0, Number(customAmount) || 0);
    const note =
      mode === "EXAM_AUTO" && examForPreview
        ? `${notePrefix} ${examForPreview.code}`
        : `${notePrefix} PAYMENT`;

    if (!/^[\w.\-]+@[\w.\-]+$/.test(upiId) || payeeName.length < 2) {
      setError("Enter a valid UPI ID and Display Name to preview the QR.");
      return;
    }

    setError(null);
    setRefreshingQr(true);
    try {
      const res = await fetch("/api/admin/upi-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          upiId,
          payeeName,
          amount: resolvedAmount > 0 ? resolvedAmount : undefined,
          note,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to generate QR preview.");
        return;
      }
      setPreviewQr(json.qrDataUrl);
      setPreviewUri(json.uri);
      setPreviewAmount(json.amount ?? 0);
    } catch {
      setError("Network error while generating QR preview.");
    } finally {
      setRefreshingQr(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const payload = {
        siteName: form.siteName.trim(),
        tagline: form.tagline.trim(),
        announcement: form.announcement.trim(),
        heroTitle: form.heroTitle.trim(),
        heroSubtitle: form.heroSubtitle.trim(),
        topperPrizeAmount: Number(form.topperPrizeAmount),
        prizeDescription: form.prizeDescription.trim(),
        upiId: form.upiId.trim(),
        upiPayeeName: form.upiPayeeName.trim(),
        upiNotePrefix: form.upiNotePrefix.trim(),
        upiAmountMode: form.upiAmountMode,
        upiCustomAmount: Math.max(0, Number(form.upiCustomAmount) || 0),
        contactPhone: form.contactPhone.trim(),
        defaultMaxTabSwitches: Number(form.defaultMaxTabSwitches),
        minRedemptionAmount: Math.max(1, Number(form.minRedemptionAmount) || 1),
        maxRedemptionAmount: Math.max(
          Math.max(1, Number(form.minRedemptionAmount) || 1),
          Number(form.maxRedemptionAmount) || 50000
        ),
        maxDailyRedemptions: Math.max(0, Math.floor(Number(form.maxDailyRedemptions) || 0)),
        upiChangeCooldownHours: Math.max(0, Math.floor(Number(form.upiChangeCooldownHours) || 0)),
        rules: form.rulesText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      };

      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to update settings.");
        return;
      }
      await regenerateLivePreview({
        upiId: payload.upiId,
        payeeName: payload.upiPayeeName,
        mode: payload.upiAmountMode,
        customAmount: payload.upiCustomAmount,
        notePrefix: payload.upiNotePrefix,
      });
      setMessage("UPI QR Code & Site Settings saved and live immediately!");
      onSaved();
    } catch {
      setError("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadQr = () => {
    const suffix =
      form.upiAmountMode === "EXAM_AUTO" && selectedExam
        ? `${selectedExam.code}_${selectedExam.fee}`
        : previewAmount > 0
          ? `INR_${previewAmount}`
          : "OPEN_AMOUNT";
    const a = document.createElement("a");
    a.href = previewQr;
    a.download = `${form.upiPayeeName.replace(/[^a-zA-Z0-9]/g, "_")}_${suffix}_QR.png`;
    a.click();
  };

  return (
    <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-12">
      {/* Left: Admin UPI QR Generator & Controls */}
      <div className="lg:col-span-5 space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 text-[#2B4EFF]">
            <QrCode className="h-5 w-5" />
            <h2 className="text-base font-extrabold text-[#0B1221]">
              Generate & Set Admin UPI QR
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Students see only your <strong>Display Name</strong> and QR image (raw UPI ID stays
            hidden from the public website and student APIs).
          </p>

          <div className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Display Name on QR (Public Name) *
              </label>
              <input
                type="text"
                required
                value={form.upiPayeeName}
                onChange={(e) => setForm((f) => ({ ...f, upiPayeeName: e.target.value }))}
                placeholder="e.g. Apex Scholar Exams"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-[#2B4EFF]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Admin UPI ID (Private — Admin Only) *
              </label>
              <input
                type="text"
                required
                value={form.upiId}
                onChange={(e) => setForm((f) => ({ ...f, upiId: e.target.value }))}
                placeholder="e.g. yourname@okaxis"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm outline-none focus:border-[#2B4EFF]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Payment Note Prefix
              </label>
              <input
                type="text"
                required
                value={form.upiNotePrefix}
                onChange={(e) => setForm((f) => ({ ...f, upiNotePrefix: e.target.value }))}
                placeholder="APEXEXAM"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm outline-none focus:border-[#2B4EFF]"
              />
            </div>

            {/* AMOUNT MODE: AUTO EXAM FEE vs CUSTOM AMOUNT */}
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-3">
              <p className="text-xs font-extrabold text-[#0B1221]">QR Amount Mode</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setForm((f) => ({ ...f, upiAmountMode: "EXAM_AUTO" }));
                    regenerateLivePreview({ mode: "EXAM_AUTO" });
                  }}
                  className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                    form.upiAmountMode === "EXAM_AUTO"
                      ? "bg-[#2B4EFF] text-white shadow-sm"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Auto Exam-Wise Fee
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForm((f) => ({ ...f, upiAmountMode: "CUSTOM" }));
                    regenerateLivePreview({ mode: "CUSTOM" });
                  }}
                  className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                    form.upiAmountMode === "CUSTOM"
                      ? "bg-[#2B4EFF] text-white shadow-sm"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Set Custom Amount
                </button>
              </div>

              {form.upiAmountMode === "EXAM_AUTO" ? (
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Select Exam to Auto-Fetch Fee in QR Preview
                  </label>
                  <select
                    value={selectedPreviewExamId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedPreviewExamId(nextId);
                      regenerateLivePreview({ mode: "EXAM_AUTO", examId: nextId });
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0B1221]"
                  >
                    {exams.length === 0 ? (
                      <option value="">No exams created yet</option>
                    ) : (
                      exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.code} — {ex.title} ({formatINR(ex.fee)})
                        </option>
                      ))
                    )}
                  </select>
                  <p className="mt-1.5 text-[10px] text-slate-600">
                    Each student automatically gets the exact fee set for the exam they select.
                  </p>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Custom Amount (₹) — enter 0 for open amount
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={form.upiCustomAmount}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          upiCustomAmount: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      placeholder="e.g. 99"
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-[#0B1221]"
                    />
                    <button
                      type="button"
                      onClick={() => regenerateLivePreview({ mode: "CUSTOM" })}
                      className="rounded-xl bg-[#0B1221] px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      Apply
                    </button>
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-600">
                    When saved, this custom amount overrides exam fees in generated UPI QR codes
                    (set 0 to let the payer type the amount manually).
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center">
            <p className="text-sm font-extrabold text-[#0B1221]">{form.upiPayeeName}</p>
            <p className="mt-0.5 text-xs font-bold text-[#2B4EFF]">
              {previewAmount > 0 ? `Amount: ${formatINR(previewAmount)}` : "Open Amount (Payer Enters)"}
            </p>
            <div className="mx-auto my-3 inline-block rounded-2xl border-2 border-slate-200 bg-white p-2.5 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewQr} alt="Admin UPI QR Preview" className="h-48 w-48" />
            </div>
            <p className="truncate font-mono text-[10px] text-slate-400" title={previewUri}>
              Admin preview URI: {previewUri}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                disabled={refreshingQr}
                onClick={() => regenerateLivePreview()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshingQr ? "animate-spin" : ""}`} />
                Refresh QR
              </button>
              <button
                type="button"
                onClick={handleDownloadQr}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" /> Download PNG
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Landing Page, Prize & Rules Controls */}
      <div className="lg:col-span-7 space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-[#0B1221]">
            Landing Page, ₹10,000 Prize & Anti-Cheat Controls
          </h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Platform Name</label>
              <input
                type="text"
                required
                value={form.siteName}
                onChange={(e) => setForm((f) => ({ ...f, siteName: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Topper Prize Amount (₹)
              </label>
              <input
                type="number"
                required
                value={form.topperPrizeAmount}
                onChange={(e) =>
                  setForm((f) => ({ ...f, topperPrizeAmount: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-amber-700"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Top Announcement Strip</label>
            <input
              type="text"
              value={form.announcement}
              onChange={(e) => setForm((f) => ({ ...f, announcement: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Hero Headline</label>
            <input
              type="text"
              required
              value={form.heroTitle}
              onChange={(e) => setForm((f) => ({ ...f, heroTitle: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Hero Subtitle</label>
            <textarea
              rows={2}
              required
              value={form.heroSubtitle}
              onChange={(e) => setForm((f) => ({ ...f, heroSubtitle: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Prize Description</label>
            <textarea
              rows={2}
              value={form.prizeDescription}
              onChange={(e) => setForm((f) => ({ ...f, prizeDescription: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Contact Phone <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="text"
                value={form.contactPhone}
                onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))}
                placeholder="Optional helpline number"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Default Tab Strikes
              </label>
              <input
                type="number"
                min={1}
                max={10}
                required
                value={form.defaultMaxTabSwitches}
                onChange={(e) =>
                  setForm((f) => ({ ...f, defaultMaxTabSwitches: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Student inquiries are received through the <strong>/contact</strong> form and stored in
            the <strong>Messages</strong> tab (no email support needed).
          </p>

          {/* Wallet Redemption Limits & Security */}
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
            <p className="text-xs font-extrabold text-[#0B1221]">
              Wallet Redemption Limits &amp; UPI Security
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Min Redemption Amount (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={form.minRedemptionAmount}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, minRedemptionAmount: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Max Redemption Amount (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  value={form.maxRedemptionAmount}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, maxRedemptionAmount: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Daily Request Cap <span className="font-normal text-slate-400">(0 = unlimited)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={form.maxDailyRedemptions}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, maxDailyRedemptions: Math.max(0, Math.floor(Number(e.target.value) || 0)) }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Saved UPI Change Cooldown (hrs)
                </label>
                <input
                  type="number"
                  min={0}
                  max={720}
                  value={form.upiChangeCooldownHours}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, upiChangeCooldownHours: Math.max(0, Math.floor(Number(e.target.value) || 0)) }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Anti-Cheat Rules Displayed on Landing Page (one per line)
            </label>
            <textarea
              rows={5}
              value={form.rulesText}
              onChange={(e) => setForm((f) => ({ ...f, rulesText: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs leading-relaxed"
            />
          </div>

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

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#1E38CC] disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save All Settings & Regenerate UPI QR
          </button>
        </div>
      </div>
    </form>
  );
}
