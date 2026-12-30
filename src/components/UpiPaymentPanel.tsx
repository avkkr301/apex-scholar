"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tag,
  Upload,
  Wallet,
} from "lucide-react";
import { formatINR } from "@/lib/format";
import { compressScreenshot, formatBytes } from "@/lib/image-compress";

export interface PaymentQrData {
  upiPayeeName: string;
  amount: number;
  originalAmount?: number;
  discountAmount?: number;
  promoCode?: string;
  walletAmountUsed?: number;
  note: string;
  qrDataUrl: string;
}

interface UpiPaymentPanelProps {
  registrationId: string;
  regNo: string;
  examTitle: string;
  payment: PaymentQrData;
  lookupCredentials?: { regNo: string; contact: string };
  rejectionReason?: string;
  walletBalance?: number;
  walletTableReady?: boolean;
  onAddBalanceToWallet?: () => void;
  onWalletUpdated?: (newBalance: number) => void;
  onSuccess: (mode?: "proof" | "wallet" | "promo") => void;
  onUploadLater?: () => void;
}

export function UpiPaymentPanel({
  registrationId,
  regNo,
  examTitle,
  payment,
  lookupCredentials,
  rejectionReason,
  walletBalance = 0,
  walletTableReady = false,
  onAddBalanceToWallet,
  onWalletUpdated,
  onSuccess,
  onUploadLater,
}: UpiPaymentPanelProps) {
  const [livePayment, setLivePayment] = useState<PaymentQrData>(payment);
  const [refreshingQr, setRefreshingQr] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [utrNumber, setUtrNumber] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [compressInfo, setCompressInfo] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoSuccess, setPromoSuccess] = useState<string | null>(null);
  const [autoEnrolledFree, setAutoEnrolledFree] = useState(false);
  const [paidViaWalletSuccess, setPaidViaWalletSuccess] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [localWalletBalance, setLocalWalletBalance] = useState(walletBalance);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalWalletBalance(walletBalance);
  }, [walletBalance]);

  const handleApplyPartialWallet = async () => {
    if (walletBusy) return;
    setWalletBusy(true);
    setWalletError(null);
    setError(null);
    try {
      const res = await fetch(`/api/student/registrations/${registrationId}/apply-wallet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWalletError(json.error ?? "Failed to apply wallet balance.");
        return;
      }
      if (typeof json.newAvailableBalance === "number") {
        setLocalWalletBalance(json.newAvailableBalance);
        onWalletUpdated?.(json.newAvailableBalance);
      }
      if (json.fullyPaid) {
        setPaidViaWalletSuccess(true);
        setTimeout(() => onSuccess("wallet"), 1100);
        return;
      }
      if (json.payment?.qrDataUrl) {
        setLivePayment(json.payment as PaymentQrData);
      }
      setConfirmed(false);
      setPromoSuccess(
        `Applied ${formatINR(json.walletUsed)} from Wallet! Now pay only remaining ${formatINR(json.remainingUpiFee)} using the updated UPI QR.`
      );
    } catch {
      setWalletError("Network error while applying wallet balance.");
    } finally {
      setWalletBusy(false);
    }
  };

  const handleRemovePartialWallet = async () => {
    if (walletBusy) return;
    setWalletBusy(true);
    setWalletError(null);
    setError(null);
    try {
      const res = await fetch(`/api/student/registrations/${registrationId}/apply-wallet`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWalletError(json.error ?? "Failed to remove wallet split.");
        return;
      }
      if (typeof json.newAvailableBalance === "number") {
        setLocalWalletBalance(json.newAvailableBalance);
        onWalletUpdated?.(json.newAvailableBalance);
      }
      if (json.payment?.qrDataUrl) {
        setLivePayment(json.payment as PaymentQrData);
      }
      setPromoSuccess(
        `Refunded ${formatINR(json.refundedAmount)} back to your wallet. QR updated to full fee ${formatINR(json.newFeeAmount)}.`
      );
    } catch {
      setWalletError("Network error while removing wallet split.");
    } finally {
      setWalletBusy(false);
    }
  };

  const handlePayWithWallet = async () => {
    if (walletBusy) return;
    setWalletBusy(true);
    setWalletError(null);
    setError(null);
    try {
      const res = await fetch(`/api/student/registrations/${registrationId}/pay-wallet`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWalletError(json.error ?? "Failed to pay using wallet balance.");
        return;
      }
      setPaidViaWalletSuccess(true);
      setTimeout(() => {
        onSuccess("wallet");
      }, 1100);
    } catch {
      setWalletError("Network error while paying with wallet. Please try again.");
    } finally {
      setWalletBusy(false);
    }
  };

  const handleApplyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code || promoBusy) return;
    setPromoBusy(true);
    setPromoError(null);
    setPromoSuccess(null);
    try {
      const res = await fetch(`/api/registrations/${registrationId}/apply-promo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          ...(lookupCredentials
            ? { regNo: lookupCredentials.regNo, contact: lookupCredentials.contact }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPromoError(json.error ?? "Invalid promo code.");
        return;
      }
      if (json.autoApproved) {
        setAutoEnrolledFree(true);
        setPromoSuccess(
          `Promo code ${json.promo.code} applied (100% OFF)! You are directly enrolled — no payment proof needed.`
        );
        setTimeout(() => {
          onSuccess("promo");
        }, 1200);
        return;
      }
      if (json.payment?.qrDataUrl) {
        setLivePayment(json.payment as PaymentQrData);
      }
      setPromoSuccess(
        `Applied ${json.promo.code} (${json.promo.discountPercent}% OFF)! Pay updated fee ${formatINR(json.promo.finalFee)} only.`
      );
      setPromoInput("");
    } catch {
      setPromoError("Network error while applying promo code.");
    } finally {
      setPromoBusy(false);
    }
  };

  const fetchLatestQr = useCallback(async () => {
    setRefreshingQr(true);
    try {
      const qs = lookupCredentials
        ? `?regNo=${encodeURIComponent(lookupCredentials.regNo)}&contact=${encodeURIComponent(lookupCredentials.contact)}`
        : "";
      const res = await fetch(`/api/registrations/${registrationId}/qr${qs}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json.payment?.qrDataUrl) {
        setLivePayment(json.payment as PaymentQrData);
      }
    } catch {
      // keep existing QR fallback if transient network issue
    } finally {
      setRefreshingQr(false);
    }
  }, [lookupCredentials, registrationId]);

  // Always pull fresh UPI QR from live Supabase settings when panel opens
  useEffect(() => {
    fetchLatestQr();
  }, [fetchLatestQr]);

  const handleCopyRegNo = async () => {
    try {
      await navigator.clipboard.writeText(regNo);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadQr = () => {
    const a = document.createElement("a");
    a.href = livePayment.qrDataUrl;
    a.download = `${livePayment.upiPayeeName.replace(/[^a-zA-Z0-9]/g, "_")}_${regNo}_QR.png`;
    a.click();
  };

  const handleFileChange = async (selected: File | null) => {
    setError(null);
    setCompressInfo(null);
    if (!selected) {
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    if (!["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(selected.type)) {
      setError("Please select a PNG, JPG, or WEBP screenshot image.");
      return;
    }
    if (selected.size > 12 * 1024 * 1024) {
      setError("File size must be under 12 MB.");
      return;
    }
    const { file: optimized, originalSize, compressedSize } = await compressScreenshot(
      selected,
      1400,
      0.82,
      500 * 1024
    );
    setFile(optimized);
    setPreviewUrl(URL.createObjectURL(optimized));
    if (compressedSize < originalSize) {
      setCompressInfo(
        `Optimized: ${formatBytes(originalSize)} → ${formatBytes(compressedSize)}`
      );
    } else {
      setCompressInfo(formatBytes(originalSize));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!confirmed) {
      setError("Please tick the box to confirm you have completed the UPI payment.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("confirmed", "true");
      fd.append("utrNumber", utrNumber.trim());
      if (file) {
        fd.append("screenshot", file);
      }
      if (lookupCredentials) {
        fd.append("regNo", lookupCredentials.regNo);
        fd.append("contact", lookupCredentials.contact);
      }

      const res = await fetch(`/api/registrations/${registrationId}/payment`, {
        method: "POST",
        body: fd,
      });
      const rawText = await res.text();
      let data: { error?: string } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        if (res.status === 413) {
          setError("Screenshot is too large for the server (max 4 MB). Please crop or choose a smaller image.");
        } else {
          setError(`Upload failed (HTTP ${res.status}). Please try again.`);
        }
        return;
      }
      if (!res.ok) {
        setError(data.error ?? `Upload failed (HTTP ${res.status}). Please try again.`);
        return;
      }
      onSuccess("proof");
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? `Upload error: ${err.message}`
          : "Connection failed while uploading screenshot. Please check your internet and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (autoEnrolledFree || paidViaWalletSuccess) {
    return (
      <div className="rounded-3xl border-2 border-emerald-300 bg-emerald-50/70 p-8 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div>
          <h3 className="text-xl font-extrabold text-[#0B1221]">
            {paidViaWalletSuccess
              ? "Paid via Wallet — Seat Confirmed!"
              : "100% Discount Applied — Enrolled!"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-emerald-900">
            {paidViaWalletSuccess
              ? `Paid ${formatINR(livePayment.amount)} instantly from your wallet balance. Your exam seat is approved — no screenshot upload required!`
              : promoSuccess ||
                "Your seat is confirmed directly. No UPI payment or screenshot upload is required!"}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2 font-mono text-sm font-extrabold text-[#0B1221]">
          {regNo}
        </div>
        <div>
          <button
            type="button"
            onClick={() => onSuccess(paidViaWalletSuccess ? "wallet" : "promo")}
            className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700"
          >
            View My Confirmed Exam
          </button>
        </div>
      </div>
    );
  }

  const walletUsedOnReg = livePayment.walletAmountUsed ?? 0;
  const canPayWithWallet =
    !lookupCredentials &&
    walletTableReady &&
    livePayment.amount > 0 &&
    localWalletBalance >= livePayment.amount;
  const canApplyPartialWallet =
    !lookupCredentials &&
    walletTableReady &&
    walletUsedOnReg === 0 &&
    livePayment.amount > 0 &&
    localWalletBalance > 0 &&
    localWalletBalance < livePayment.amount;
  const showWalletBox =
    !lookupCredentials &&
    walletTableReady &&
    (livePayment.amount > 0 || walletUsedOnReg > 0);

  return (
    <div className="space-y-6">
      {rejectionReason && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <p className="font-bold">Previous Screenshot Rejected by Admin</p>
          <p className="mt-1">{rejectionReason}</p>
          <p className="mt-1 text-xs text-rose-700">
            {canPayWithWallet
              ? "Re-upload a clear screenshot below, OR pay instantly using your Wallet balance to confirm your seat immediately!"
              : walletUsedOnReg > 0
                ? `Your ${formatINR(walletUsedOnReg)} wallet split is still applied — please upload a clear screenshot for the remaining ${formatINR(livePayment.amount)} UPI payment.`
                : "Please upload a fresh, clear payment screenshot showing the UTR/Transaction ID and amount."}
          </p>
        </div>
      )}

      {/* Pay Instantly or Split Payment via Wallet Balance (works for new, missed, AND rejected payments) */}
      {showWalletBox && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 p-4 ${
            canPayWithWallet || walletUsedOnReg > 0
              ? "border-emerald-300 bg-emerald-50/80"
              : "border-indigo-200 bg-indigo-50/50"
          }`}
        >
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-extrabold text-[#0B1221]">
              <Wallet
                className={`h-4 w-4 shrink-0 ${
                  canPayWithWallet || walletUsedOnReg > 0 ? "text-emerald-600" : "text-[#2B4EFF]"
                }`}
              />
              {walletUsedOnReg > 0
                ? `Split Payment Active — ${formatINR(walletUsedOnReg)} Applied from Wallet!`
                : canPayWithWallet
                  ? "Skip Screenshot — Pay Instantly with Wallet!"
                  : canApplyPartialWallet
                    ? "Use Partial Wallet Balance + Pay Remaining via QR"
                    : "Wallet Balance Option"}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {walletUsedOnReg > 0 ? (
                <>
                  Wallet Paid: <strong className="text-emerald-700">{formatINR(walletUsedOnReg)}</strong>
                  {" • "}Remaining to Pay via UPI QR:{" "}
                  <strong className="font-mono text-[#0B1221]">{formatINR(livePayment.amount)}</strong>
                </>
              ) : (
                <>
                  Available Balance:{" "}
                  <strong className="font-mono text-[#0B1221]">
                    {formatINR(localWalletBalance)}
                  </strong>
                  {" • "}
                  {livePayment.walletAmountUsed ? "Remaining Fee: " : "Exam Fee: "}
                  <strong className="font-mono text-[#0B1221]">
                    {formatINR(livePayment.amount)}
                  </strong>
                  {canApplyPartialWallet && (
                    <>
                      {" "}→ Pay only{" "}
                      <strong className="text-emerald-700">
                        {formatINR(livePayment.amount - localWalletBalance)}
                      </strong>{" "}
                      via UPI QR!
                    </>
                  )}
                </>
              )}
            </p>
            {walletError && (
              <p className="mt-1.5 text-xs font-bold text-rose-600">{walletError}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {walletUsedOnReg > 0 && (
              <button
                type="button"
                disabled={walletBusy}
                onClick={handleRemovePartialWallet}
                className="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-[11px] font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                {walletBusy ? "Refunding..." : `Remove (${formatINR(walletUsedOnReg)} Refund)`}
              </button>
            )}
            {canPayWithWallet ? (
              <button
                type="button"
                disabled={walletBusy}
                onClick={handlePayWithWallet}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {walletBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Confirming...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Pay {formatINR(livePayment.amount)} via Wallet
                  </>
                )}
              </button>
            ) : canApplyPartialWallet ? (
              <button
                type="button"
                disabled={walletBusy}
                onClick={handleApplyPartialWallet}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#1E38CC] disabled:opacity-60"
              >
                {walletBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Applying...
                  </>
                ) : (
                  <>
                    <Wallet className="h-3.5 w-3.5" />
                    Apply {formatINR(localWalletBalance)} Wallet
                  </>
                )}
              </button>
            ) : (
              walletUsedOnReg === 0 &&
              onAddBalanceToWallet && (
                <button
                  type="button"
                  onClick={onAddBalanceToWallet}
                  className="shrink-0 rounded-xl border border-[#2B4EFF] bg-white px-3.5 py-2 text-xs font-extrabold text-[#2B4EFF] transition hover:bg-indigo-100"
                >
                  Add Balance →
                </button>
              )
            )}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Dynamic Admin UPI QR */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-center">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-[#2B4EFF]">
            <Smartphone className="h-3.5 w-3.5" />
            GPay • PhonePe • Paytm • BHIM
          </div>

          <p className="text-sm font-bold text-[#0B1221]">{livePayment.upiPayeeName}</p>
          <p className="mt-0.5 text-xs text-slate-500">{examTitle}</p>

          <div className="relative mx-auto my-4 inline-block rounded-2xl border-2 border-slate-200 bg-white p-3 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={livePayment.qrDataUrl}
              alt={`UPI QR code for ${livePayment.upiPayeeName}`}
              className={`h-52 w-52 transition-opacity sm:h-56 sm:w-56 ${
                refreshingQr ? "opacity-40" : "opacity-100"
              }`}
            />
            {refreshingQr && (
              <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-white/60">
                <Loader2 className="h-6 w-6 animate-spin text-[#2B4EFF]" />
              </div>
            )}
          </div>

          <div className="text-3xl font-extrabold tracking-tight text-[#0B1221]">
            {formatINR(livePayment.amount)}
          </div>
          {livePayment.originalAmount && livePayment.discountAmount ? (
            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs">
              <span className="text-slate-400 line-through">
                {formatINR(livePayment.originalAmount)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                <Tag className="h-3 w-3" />
                {livePayment.promoCode} (−{formatINR(livePayment.discountAmount)})
              </span>
            </div>
          ) : null}
          <p className="mt-1 text-xs font-medium text-slate-500">
            {walletUsedOnReg > 0
              ? `Remaining UPI Amount (${formatINR(walletUsedOnReg)} already paid from Wallet)`
              : livePayment.promoCode
                ? "Discounted Registration Fee"
                : "Exact Exam Registration Fee"}
          </p>

          {/* Optional Promo Code box for unpaid registrations */}
          {!livePayment.promoCode && !autoEnrolledFree && (
            <div className="mt-3 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-2.5 text-left">
              {!promoOpen ? (
                <button
                  type="button"
                  onClick={() => setPromoOpen(true)}
                  className="flex w-full items-center justify-center gap-1.5 text-xs font-bold text-[#2B4EFF] hover:underline"
                >
                  <Tag className="h-3.5 w-3.5" /> Have a Promo Code? Apply Discount
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) =>
                        setPromoInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))
                      }
                      placeholder="Enter promo code"
                      className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold uppercase outline-none focus:border-[#2B4EFF]"
                    />
                    <button
                      type="button"
                      disabled={promoBusy || !promoInput.trim()}
                      onClick={handleApplyPromo}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2B4EFF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-50"
                    >
                      {promoBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                      Apply
                    </button>
                  </div>
                  {promoError && (
                    <p className="text-[11px] font-bold text-rose-600">{promoError}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {promoSuccess && (
            <div className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{promoSuccess}</span>
            </div>
          )}

          <div className="mt-4 space-y-2 text-left">
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Payee Name
              </p>
              <p className="truncate text-sm font-extrabold text-[#0B1221]">
                {livePayment.upiPayeeName}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-500">
                  Your Registration No. (Put in Note)
                </p>
                <p className="truncate font-mono text-sm font-bold text-[#2B4EFF]">{regNo}</p>
              </div>
              <button
                type="button"
                onClick={handleCopyRegNo}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[#2B4EFF] shadow-sm hover:bg-indigo-100"
              >
                {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={handleDownloadQr}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#2B4EFF] bg-white px-4 py-2.5 text-xs font-bold text-[#2B4EFF] transition hover:bg-indigo-50"
            >
              <Download className="h-3.5 w-3.5" />
              Save QR Image
            </button>
            <button
              type="button"
              disabled={refreshingQr}
              onClick={fetchLatestQr}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              title="Fetch latest QR"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingQr ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Right: Confirm Payment + Share Screenshot */}
        <form onSubmit={handleSubmit} className="flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-bold text-[#0B1221]">
                Confirm Payment & Upload Screenshot
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                After paying {formatINR(livePayment.amount)} to <strong>{livePayment.upiPayeeName}</strong>,
                tick the confirmation below and upload your screenshot so the admin can verify and
                approve your Registration No. (<span className="font-mono font-semibold">{regNo}</span>).
              </p>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-[#2B4EFF]/50">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#2B4EFF] focus:ring-[#2B4EFF]"
              />
              <span className="text-sm font-semibold text-[#0B1221]">
                I confirm that I have paid {formatINR(livePayment.amount)} via UPI (GPay / PhonePe / Paytm / BHIM).
              </span>
            </label>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                UTR / Transaction Reference ID <span className="font-normal text-slate-400">(Recommended)</span>
              </label>
              <input
                type="text"
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                placeholder="e.g. 435512908812"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/20"
              />
            </div>

            {/* Screenshot Dropzone — Optional */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Upload Payment Screenshot{" "}
                <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              {!confirmed ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
                  <ShieldCheck className="mx-auto h-6 w-6 text-slate-300" />
                  <p className="mt-1.5 text-xs font-semibold text-slate-500">
                    Tick the payment confirmation checkbox above to submit (screenshot is optional).
                  </p>
                </div>
              ) : (
                <div
                  onClick={() => inputRef.current?.click()}
                  className="cursor-pointer rounded-2xl border-2 border-dashed border-[#2B4EFF]/40 bg-indigo-50/40 p-4 text-center transition hover:border-[#2B4EFF] hover:bg-indigo-50/70"
                >
                  <input
                    ref={inputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                  {previewUrl ? (
                    <div className="space-y-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt="Payment screenshot preview"
                        className="mx-auto max-h-48 rounded-xl border border-slate-200 object-contain shadow-sm"
                      />
                      <p className="text-xs font-semibold text-[#2B4EFF]">
                        {file?.name} — Click to change
                      </p>
                      {compressInfo && (
                        <p className="text-[10px] font-bold text-emerald-700">{compressInfo}</p>
                      )}
                    </div>
                  ) : (
                    <div className="py-4">
                      <ImagePlus className="mx-auto h-8 w-8 text-[#2B4EFF]" />
                      <p className="mt-2 text-sm font-bold text-[#0B1221]">
                        Click to upload payment screenshot
                      </p>
                      <p className="mt-1 text-xs text-slate-500">PNG, JPG, or WEBP (Max 5 MB)</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={submitting || !confirmed}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1E38CC] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting Confirmation...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  {file
                    ? "Submit Payment Proof for Admin Approval"
                    : "Submit Payment Confirmation for Admin Approval"}
                </>
              )}
            </button>

            {onUploadLater && (
              <button
                type="button"
                onClick={onUploadLater}
                className="w-full rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs font-bold text-[#2B4EFF] transition hover:bg-indigo-100"
              >
                I haven&apos;t paid yet — Save Application &amp; Upload Screenshot Later
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
