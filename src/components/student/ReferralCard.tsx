"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Gift, Loader2, Users } from "lucide-react";
import { formatINR } from "@/lib/format";

interface ReferralData {
  tableReady: boolean;
  referralCode: string;
  shareUrl: string;
  bonusPerReferral: number;
  totalReferred: number;
  totalCredited: number;
  totalEarned: number;
  newlyCredited?: number;
  referrals: Array<{
    id: string;
    friendName: string;
    status: "PENDING" | "CREDITED";
    bonusAmount: number;
    createdAt: string;
  }>;
}

export function ReferralCard({ onBonusCredited }: { onBonusCredited?: () => void }) {
  const [data, setData] = useState<ReferralData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const onBonusCreditedRef = useRef(onBonusCredited);
  useEffect(() => {
    onBonusCreditedRef.current = onBonusCredited;
  }, [onBonusCredited]);

  useEffect(() => {
    fetch("/api/student/referrals", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.referralCode) {
          setData(json as ReferralData);
          if ((json.newlyCredited ?? 0) > 0) {
            onBonusCreditedRef.current?.();
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const copyLink = () => {
    if (!data) return;
    navigator.clipboard?.writeText(data.shareUrl).catch(() => null);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white p-6">
        <Loader2 className="h-5 w-5 animate-spin text-[#2B4EFF]" />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-amber-50/50 p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-900">
            <Gift className="h-3 w-3" /> Refer &amp; Earn Wallet Credit
          </p>
          <h4 className="mt-2 text-base font-extrabold text-[#0B1221]">
            Invite friends &amp; get {formatINR(data.bonusPerReferral)} per approved enrollment
          </h4>
          <p className="mt-0.5 text-xs text-slate-600">
            Auto-credits directly to your wallet as soon as your referred friend joins an exam or course approved by admin.
          </p>
        </div>

        <div className="flex items-center gap-3 text-center">
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
            <p className="text-sm font-extrabold text-[#0B1221] tabular-nums">{data.totalReferred}</p>
            <p className="text-[10px] font-bold uppercase text-slate-500">Invited</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
            <p className="text-sm font-extrabold text-emerald-700 tabular-nums">
              {formatINR(data.totalEarned)}
            </p>
            <p className="text-[10px] font-bold uppercase text-emerald-700">Earned</p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold text-[#2B4EFF] truncate">
          {data.shareUrl}
        </div>
        <button
          type="button"
          onClick={copyLink}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Link Copied!" : "Copy Referral Link"}
        </button>
      </div>

      {!data.tableReady && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
          Referral tracking table is pending setup by admin. Your code is saved and ready once enabled.
        </p>
      )}

      {data.referrals.length > 0 && (
        <div className="mt-4 border-t border-slate-200/70 pt-3">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold text-slate-600">
            <Users className="h-3.5 w-3.5" /> Your Invited Friends
          </p>
          <div className="flex flex-wrap gap-2">
            {data.referrals.slice(0, 12).map((r) => (
              <span
                key={r.id}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  r.status === "CREDITED"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {r.friendName} •{" "}
                {r.status === "CREDITED"
                  ? `+${formatINR(r.bonusAmount)} Credited`
                  : "Pending Approval"}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
