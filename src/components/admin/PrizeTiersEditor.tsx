"use client";

import { Plus, Trash2, Trophy } from "lucide-react";
import { formatINR } from "@/lib/format";
import {
  DEFAULT_PRIZE_TIERS,
  formatRankRange,
  getPrizeStats,
  singleWinnerTier,
} from "@/lib/prizes";
import type { PrizeTier } from "@/lib/types";

interface PrizeTiersEditorProps {
  tiers: PrizeTier[];
  onChange: (next: PrizeTier[]) => void;
}

export function PrizeTiersEditor({ tiers, onChange }: PrizeTiersEditorProps) {
  const stats = getPrizeStats(tiers, 0);

  const updateRow = (index: number, patch: Partial<PrizeTier>) => {
    const next = tiers.map((row, idx) => {
      if (idx !== index) return row;
      const merged = { ...row, ...patch };
      merged.rankFrom = Math.max(1, Math.floor(Number(merged.rankFrom) || 1));
      merged.rankTo = Math.max(merged.rankFrom, Math.floor(Number(merged.rankTo) || merged.rankFrom));
      merged.amount = Math.max(0, Number(merged.amount) || 0);
      return merged;
    });
    onChange(next);
  };

  const addRow = () => {
    const maxTo = tiers.reduce((m, r) => Math.max(m, r.rankTo), 0);
    const nextFrom = maxTo + 1;
    onChange([
      ...tiers,
      {
        rankFrom: nextFrom,
        rankTo: nextFrom,
        amount: 500,
        label: nextFrom === 1 ? "Champion" : "Winner",
      },
    ]);
  };

  const removeRow = (index: number) => {
    if (tiers.length <= 1) return;
    onChange(tiers.filter((_, idx) => idx !== index));
  };

  return (
    <div className="rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50/80 via-white to-yellow-50/60 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
            <Trophy className="h-4 w-4 text-amber-600" />
            Winner Prize Distribution (Customizable per Exam)
          </p>
          <p className="mt-0.5 text-[11px] text-amber-900/80">
            Set 1 winner only, top 3, top 50, or any custom rank ranges &amp; prize amounts.
          </p>
        </div>

        {/* One-click templates */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onChange(singleWinnerTier(10000))}
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-100"
          >
            1st Only (₹10k)
          </button>
          <button
            type="button"
            onClick={() =>
              onChange([
                { rankFrom: 1, rankTo: 1, amount: 5000, label: "Champion" },
                { rankFrom: 2, rankTo: 2, amount: 3000, label: "1st Runner-Up" },
                { rankFrom: 3, rankTo: 3, amount: 2000, label: "2nd Runner-Up" },
              ])
            }
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-100"
          >
            Top 3 Preset
          </button>
          <button
            type="button"
            onClick={() => onChange(DEFAULT_PRIZE_TIERS.map((t) => ({ ...t })))}
            className="rounded-lg border border-amber-400 bg-amber-100 px-2.5 py-1 text-[10px] font-extrabold text-amber-950 hover:bg-amber-200"
          >
            Top 50 Default
          </button>
        </div>
      </div>

      {/* Header labels on sm+ */}
      <div className="hidden grid-cols-12 gap-2 px-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 sm:grid">
        <div className="col-span-2">From Rank</div>
        <div className="col-span-2">To Rank</div>
        <div className="col-span-3">Prize / Winner (₹)</div>
        <div className="col-span-3">Title / Label</div>
        <div className="col-span-2 text-right">Range / Del</div>
      </div>

      <div className="space-y-2">
        {tiers.map((row, idx) => (
          <div
            key={idx}
            className="grid grid-cols-2 items-center gap-2 rounded-xl border border-amber-200/80 bg-white p-2.5 sm:grid-cols-12 sm:p-2"
          >
            <div className="sm:col-span-2">
              <label className="mb-0.5 block text-[10px] font-bold text-slate-400 sm:hidden">
                From Rank
              </label>
              <input
                type="number"
                min={1}
                max={100000}
                value={row.rankFrom}
                onChange={(e) => updateRow(idx, { rankFrom: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs font-bold text-[#0B1221] outline-none focus:border-amber-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-0.5 block text-[10px] font-bold text-slate-400 sm:hidden">
                To Rank
              </label>
              <input
                type="number"
                min={row.rankFrom}
                max={100000}
                value={row.rankTo}
                onChange={(e) => updateRow(idx, { rankTo: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs font-bold text-[#0B1221] outline-none focus:border-amber-500"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-0.5 block text-[10px] font-bold text-slate-400 sm:hidden">
                Prize / Winner (₹)
              </label>
              <input
                type="number"
                min={0}
                max={10000000}
                value={row.amount}
                onChange={(e) => updateRow(idx, { amount: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs font-extrabold text-amber-800 outline-none focus:border-amber-500"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-0.5 block text-[10px] font-bold text-slate-400 sm:hidden">
                Label
              </label>
              <input
                type="text"
                maxLength={80}
                value={row.label ?? ""}
                onChange={(e) => updateRow(idx, { label: e.target.value })}
                placeholder="e.g. Champion"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-amber-500"
              />
            </div>

            <div className="col-span-2 flex items-center justify-between gap-1 sm:col-span-2 sm:justify-end">
              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                {formatRankRange(row.rankFrom, row.rankTo)}
              </span>
              <button
                type="button"
                disabled={tiers.length <= 1}
                onClick={() => removeRow(idx)}
                title="Remove tier"
                className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add row + live summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" /> Add Prize Tier
        </button>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-amber-900">
            Total Winners: {stats.totalWinners}
          </span>
          <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-emerald-800">
            Total Prize Pool: {formatINR(stats.totalPool)}
          </span>
        </div>
      </div>
    </div>
  );
}
