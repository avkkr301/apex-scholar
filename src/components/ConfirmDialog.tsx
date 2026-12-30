"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, Loader2, Trash2, X } from "lucide-react";

export type ConfirmTone = "danger" | "warning" | "primary";

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  inputLabel?: string;
  inputPlaceholder?: string;
  inputDefault?: string;
  inputRequired?: boolean;
  onConfirm: (inputValue: string) => void | Promise<void>;
}

export function ConfirmDialog({
  dialog,
  onClose,
}: {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}) {
  const [inputValue, setInputValue] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (dialog) {
      setInputValue(dialog.inputDefault ?? "");
      setBusy(false);
    }
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog, busy, onClose]);

  if (!dialog) return null;

  const tone: ConfirmTone = dialog.tone ?? "danger";
  const Icon =
    tone === "danger" ? Trash2 : tone === "warning" ? AlertTriangle : HelpCircle;
  const iconCls =
    tone === "danger"
      ? "border-rose-200 bg-rose-50 text-rose-600"
      : tone === "warning"
        ? "border-amber-200 bg-amber-50 text-amber-600"
        : "border-indigo-200 bg-indigo-50 text-[#2B4EFF]";
  const btnCls =
    tone === "danger"
      ? "bg-rose-600 hover:bg-rose-700 text-white"
      : tone === "warning"
        ? "bg-amber-500 hover:bg-amber-600 text-[#0B1221]"
        : "bg-[#2B4EFF] hover:bg-[#1E38CC] text-white";
  const barCls =
    tone === "danger"
      ? "from-rose-500 via-red-500 to-orange-400"
      : tone === "warning"
        ? "from-amber-400 via-orange-400 to-yellow-300"
        : "from-[#2B4EFF] via-indigo-500 to-cyan-400";

  const handleConfirm = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (dialog.inputRequired && !inputValue.trim()) return;
    setBusy(true);
    try {
      await dialog.onConfirm(inputValue.trim());
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <form
        onSubmit={handleConfirm}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className={`h-1.5 w-full bg-gradient-to-r ${barCls}`} />

        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${iconCls}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold leading-snug text-[#0B1221]">
                  {dialog.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {dialog.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
              aria-label="Close confirmation dialog"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {dialog.inputLabel && (
            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                {dialog.inputLabel}
              </label>
              <textarea
                rows={2}
                autoFocus
                required={dialog.inputRequired}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={dialog.inputPlaceholder ?? "Add an optional note..."}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-[#0B1221] outline-none transition focus:border-[#2B4EFF] focus:bg-white focus:ring-2 focus:ring-[#2B4EFF]/20"
              />
            </div>
          )}

          <div className="mt-6 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {dialog.cancelLabel ?? "Cancel"}
            </button>
            <button
              type="submit"
              disabled={busy || (dialog.inputRequired && !inputValue.trim())}
              className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold shadow-sm transition disabled:opacity-60 ${btnCls}`}
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : tone === "primary" ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : null}
              {busy ? "Please wait..." : dialog.confirmLabel ?? "Confirm"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
