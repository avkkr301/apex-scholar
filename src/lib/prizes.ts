import type { PrizeTier } from "./types";

/**
 * Default scholarship prize ladder:
 * 1st: ₹5,000 | 2nd: ₹3,000 | 3rd: ₹2,000 | 4th–50th: ₹1,000 each
 */
export const DEFAULT_PRIZE_TIERS: PrizeTier[] = [
  { rankFrom: 1, rankTo: 1, amount: 5000, label: "Champion" },
  { rankFrom: 2, rankTo: 2, amount: 3000, label: "1st Runner-Up" },
  { rankFrom: 3, rankTo: 3, amount: 2000, label: "2nd Runner-Up" },
  { rankFrom: 4, rankTo: 50, amount: 1000, label: "Merit Winners" },
];

export function singleWinnerTier(amount: number): PrizeTier[] {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return [{ rankFrom: 1, rankTo: 1, amount: safe, label: "Rank #1 Topper" }];
}

export function formatRankOrdinal(n: number): string {
  const num = Math.max(1, Math.floor(n));
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
  switch (num % 10) {
    case 1:
      return `${num}st`;
    case 2:
      return `${num}nd`;
    case 3:
      return `${num}rd`;
    default:
      return `${num}th`;
  }
}

export function formatRankRange(from: number, to: number): string {
  const f = Math.max(1, Math.floor(from));
  const t = Math.max(f, Math.floor(to));
  if (f === t) return formatRankOrdinal(f);
  return `${formatRankOrdinal(f)}–${formatRankOrdinal(t)}`;
}

export function normalizePrizeTiers(
  raw: unknown,
  fallbackPrizeAmount = 0
): PrizeTier[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    if (fallbackPrizeAmount > 0) {
      return singleWinnerTier(fallbackPrizeAmount);
    }
    return [];
  }

  const cleaned: PrizeTier[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const rankFrom = Math.max(1, Math.floor(Number(obj.rankFrom ?? obj.rank_from ?? 1)));
    const rankToRaw = Math.floor(Number(obj.rankTo ?? obj.rank_to ?? rankFrom));
    const rankTo = Math.max(rankFrom, rankToRaw);
    const amount = Math.max(0, Number(obj.amount ?? 0));
    const label = typeof obj.label === "string" && obj.label.trim() ? obj.label.trim() : undefined;
    if (!Number.isFinite(rankFrom) || !Number.isFinite(rankTo) || !Number.isFinite(amount)) {
      continue;
    }
    cleaned.push({ rankFrom, rankTo, amount, ...(label ? { label } : {}) });
  }

  cleaned.sort((a, b) => a.rankFrom - b.rankFrom || a.rankTo - b.rankTo);
  if (cleaned.length === 0 && fallbackPrizeAmount > 0) {
    return singleWinnerTier(fallbackPrizeAmount);
  }
  return cleaned;
}

export function getPrizeStats(
  tiers: PrizeTier[] | undefined | null,
  fallbackPrizeAmount = 0
): {
  resolved: PrizeTier[];
  topPrize: number;
  rankOnePrize: number;
  totalWinners: number;
  totalPool: number;
  hasMultipleWinners: boolean;
} {
  const resolved = normalizePrizeTiers(tiers, fallbackPrizeAmount);
  if (resolved.length === 0) {
    return {
      resolved: [],
      topPrize: 0,
      rankOnePrize: 0,
      totalWinners: 0,
      totalPool: 0,
      hasMultipleWinners: false,
    };
  }

  let topPrize = 0;
  let totalPool = 0;
  const coveredRanks = new Set<number>();

  // For very large rank ranges (> 5000), avoid materializing a huge Set
  let useIntervalSum = false;
  for (const t of resolved) {
    if (t.rankTo - t.rankFrom > 5000) {
      useIntervalSum = true;
      break;
    }
  }

  let totalWinners = 0;
  if (useIntervalSum) {
    const intervals = resolved
      .filter((t) => t.amount > 0)
      .map((t) => [t.rankFrom, t.rankTo] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    let curStart = -1;
    let curEnd = -1;
    for (const [s, e] of intervals) {
      if (curStart === -1) {
        curStart = s;
        curEnd = e;
      } else if (s <= curEnd + 1) {
        curEnd = Math.max(curEnd, e);
      } else {
        totalWinners += curEnd - curStart + 1;
        curStart = s;
        curEnd = e;
      }
    }
    if (curStart !== -1) totalWinners += curEnd - curStart + 1;
  } else {
    for (const t of resolved) {
      if (t.amount > 0) {
        for (let r = t.rankFrom; r <= t.rankTo; r++) {
          coveredRanks.add(r);
        }
      }
    }
    totalWinners = coveredRanks.size;
  }

  for (const t of resolved) {
    if (t.amount > topPrize) topPrize = t.amount;
    totalPool += (t.rankTo - t.rankFrom + 1) * t.amount;
  }

  const rankOneTier = resolved.find((t) => t.rankFrom <= 1 && t.rankTo >= 1);
  const rankOnePrize = rankOneTier ? rankOneTier.amount : topPrize;

  return {
    resolved,
    topPrize,
    rankOnePrize,
    totalWinners,
    totalPool,
    hasMultipleWinners: totalWinners > 1,
  };
}

export function getPrizeForRank(
  rank: number,
  tiers: PrizeTier[] | undefined | null,
  fallbackPrizeAmount = 0
): { amount: number; label: string; tier: PrizeTier } | null {
  if (!Number.isFinite(rank) || rank < 1) return null;
  const resolved = normalizePrizeTiers(tiers, fallbackPrizeAmount);
  const match = resolved.find((t) => rank >= t.rankFrom && rank <= t.rankTo && t.amount > 0);
  if (!match) return null;
  return {
    amount: match.amount,
    label: match.label ?? `${formatRankOrdinal(rank)} Prize Winner`,
    tier: match,
  };
}

function formatINRShort(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function buildPrizeSummary(
  tiers: PrizeTier[] | undefined | null,
  fallbackPrizeAmount = 0
): string {
  const { resolved, totalWinners } = getPrizeStats(tiers, fallbackPrizeAmount);
  if (resolved.length === 0) return "No cash prize configured";
  if (resolved.length === 1 && resolved[0].rankFrom === 1 && resolved[0].rankTo === 1) {
    return `${formatINRShort(resolved[0].amount)} Cash Prize + Merit Certificate for Rank #1 Topper`;
  }
  const parts = resolved
    .slice(0, 4)
    .map(
      (t) =>
        `${formatRankRange(t.rankFrom, t.rankTo)}: ${formatINRShort(t.amount)}${t.rankTo > t.rankFrom ? " each" : ""}`
    );
  const extra = resolved.length > 4 ? ` +${resolved.length - 4} more` : "";
  return `${parts.join(" • ")}${extra} (${totalWinners} Winner${totalWinners === 1 ? "" : "s"})`;
}
