"use client";

import { useMemo, useState } from "react";
import { Activity, TrendingDown, TrendingUp } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { ExamResult } from "@/lib/types";

interface ProgressResult extends ExamResult {
  examCode: string;
  examTitle: string;
  examDate: string;
}

type MetricKey = "score" | "accuracy" | "speed";

export function ProgressChart({ results }: { results: ProgressResult[] }) {
  const [metric, setMetric] = useState<MetricKey>("score");
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const ordered = useMemo(() => {
    return [...results]
      .sort(
        (a, b) =>
          new Date(a.generatedAt || a.examDate).getTime() -
          new Date(b.generatedAt || b.examDate).getTime()
      )
      .map((r) => {
        const speedSecPerQ =
          r.totalQuestions > 0
            ? Number((r.timeTakenSeconds / r.totalQuestions).toFixed(1))
            : 0;
        return {
          ...r,
          speedSecPerQ,
          value:
            metric === "score"
              ? r.percentage
              : metric === "accuracy"
                ? r.accuracy
                : speedSecPerQ,
        };
      });
  }, [results, metric]);

  if (ordered.length === 0) return null;

  const width = 760;
  const height = 220;
  const padX = 48;
  const padY = 26;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const values = ordered.map((d) => d.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const minVal = metric === "speed" ? Math.max(0, Math.floor(rawMin * 0.8)) : 0;
  const maxVal =
    metric === "speed"
      ? Math.max(rawMax * 1.15, 10)
      : 100;
  const range = Math.max(1, maxVal - minVal);

  const getX = (i: number) =>
    ordered.length === 1 ? width / 2 : padX + (i / (ordered.length - 1)) * plotW;
  const getY = (v: number) => padY + plotH - ((v - minVal) / range) * plotH;

  const points = ordered.map((d, i) => ({ x: getX(i), y: getY(d.value), data: d }));
  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : "";

  const avg = values.reduce((s, v) => s + v, 0) / values.length;
  const avgY = getY(avg);

  const delta =
    ordered.length >= 2
      ? Number((ordered[ordered.length - 1].value - ordered[0].value).toFixed(1))
      : null;
  const isPositiveTrend =
    delta !== null && (metric === "speed" ? delta <= 0 : delta >= 0);

  const colorHex =
    metric === "score" ? "#2B4EFF" : metric === "accuracy" ? "#059669" : "#D97706";
  const formatVal = (v: number) =>
    metric === "speed" ? `${v.toFixed(1)}s/Q` : `${v.toFixed(1)}%`;

  const hovered = activeIdx !== null ? points[activeIdx] : points[points.length - 1];

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B1221]">
            <Activity className="h-5 w-5 text-[#2B4EFF]" />
            Your Performance Progress
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Track your score, accuracy, and question-solving speed across {ordered.length}{" "}
            published exam{ordered.length === 1 ? "" : "s"}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {delta !== null && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                isPositiveTrend
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-rose-50 text-rose-700 border border-rose-200"
              }`}
            >
              {isPositiveTrend ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
              {metric === "speed"
                ? delta <= 0
                  ? `${Math.abs(delta)}s/Q faster`
                  : `+${delta}s/Q slower`
                : `${delta >= 0 ? "+" : ""}${delta}% overall`}
            </span>
          )}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            {(
              [
                { id: "score", label: "Score %" },
                { id: "accuracy", label: "Accuracy %" },
                { id: "speed", label: "Speed (s/Q)" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                  metric === m.id
                    ? "bg-[#0B1221] text-white shadow-sm"
                    : "text-slate-600 hover:text-[#0B1221]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Selected / Latest Point Readout */}
      {hovered && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs">
          <div className="min-w-0">
            <span className="font-mono font-extrabold text-[#2B4EFF]">
              {hovered.data.examCode}
            </span>
            <span className="mx-1.5 text-slate-300">•</span>
            <span className="font-bold text-[#0B1221]">{hovered.data.examTitle}</span>
            <span className="ml-2 text-[11px] text-slate-400">
              ({formatDateTime(hovered.data.generatedAt)})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-bold">
            <span className="text-amber-700">Rank #{hovered.data.rank}</span>
            <span className="text-[#2B4EFF]">
              Score: {hovered.data.percentage}%
            </span>
            <span className="text-emerald-700">
              Acc: {hovered.data.accuracy}%
            </span>
            <span className="text-slate-600">
              Speed: {hovered.data.speedSecPerQ}s/Q
            </span>
          </div>
        </div>
      )}

      {/* Responsive SVG Line Chart */}
      <div className="mt-4 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[340px]"
          role="img"
          aria-label="Student progress chart"
        >
          <defs>
            <linearGradient id={`grad-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colorHex} stopOpacity="0.22" />
              <stop offset="100%" stopColor={colorHex} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = minVal + t * range;
            const y = getY(val);
            return (
              <g key={t}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
                <text
                  x={padX - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64748B"
                  fontWeight="600"
                >
                  {metric === "speed" ? `${Math.round(val)}s` : `${Math.round(val)}%`}
                </text>
              </g>
            );
          })}

          {/* Average Dashed Line */}
          {points.length > 1 && (
            <g>
              <line
                x1={padX}
                x2={width - padX}
                y1={avgY}
                y2={avgY}
                stroke={colorHex}
                strokeWidth="1.2"
                strokeDasharray="5 5"
                strokeOpacity="0.55"
              />
              <text
                x={width - padX + 4}
                y={avgY + 3}
                fontSize="9"
                fill={colorHex}
                fontWeight="700"
              >
                Avg
              </text>
            </g>
          )}

          {/* Area Fill */}
          {areaPath && <path d={areaPath} fill={`url(#grad-${metric})`} />}

          {/* Connecting Line */}
          {points.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke={colorHex}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Data Points & Labels */}
          {points.map((p, idx) => {
            const isSelected = activeIdx === idx || (activeIdx === null && idx === points.length - 1);
            return (
              <g
                key={p.data.id}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
                className="cursor-pointer"
              >
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isSelected ? 11 : 7}
                  fill={colorHex}
                  fillOpacity={isSelected ? 0.18 : 0}
                />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isSelected ? 6 : 4.5}
                  fill="#FFFFFF"
                  stroke={colorHex}
                  strokeWidth="2.5"
                />
                <text
                  x={p.x}
                  y={p.y - 11}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#0B1221"
                  fontWeight="700"
                >
                  {formatVal(p.data.value)}
                </text>
                <text
                  x={p.x}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#475569"
                  fontWeight="700"
                >
                  {p.data.examCode}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
