"use client";

import { useState } from "react";
import { BarChart3, CheckCircle2, X } from "lucide-react";

export interface LivePollState {
  id: string;
  question: string;
  options: Record<"A" | "B" | "C" | "D", string>;
  votes: Record<string, "A" | "B" | "C" | "D">; // voterPeerId -> option
  active: boolean;
}

const KEYS: Array<"A" | "B" | "C" | "D"> = ["A", "B", "C", "D"];

interface LivePollPanelProps {
  isHost: boolean;
  poll: LivePollState | null;
  myPeerId: string;
  onStartPoll: (question: string, options: Record<"A" | "B" | "C" | "D", string>) => void;
  onVote: (pollId: string, option: "A" | "B" | "C" | "D") => void;
  onEndPoll: () => void;
  onClose: () => void;
}

export function LivePollPanel({
  isHost,
  poll,
  myPeerId,
  onStartPoll,
  onVote,
  onEndPoll,
  onClose,
}: LivePollPanelProps) {
  const [question, setQuestion] = useState("");
  const [optA, setOptA] = useState("Option A");
  const [optB, setOptB] = useState("Option B");
  const [optC, setOptC] = useState("Option C");
  const [optD, setOptD] = useState("Option D");

  const counts = { A: 0, B: 0, C: 0, D: 0 };
  let totalVotes = 0;
  if (poll) {
    for (const v of Object.values(poll.votes)) {
      counts[v] = (counts[v] ?? 0) + 1;
      totalVotes += 1;
    }
  }
  const myVote = poll ? poll.votes[myPeerId] : undefined;

  return (
    <div className="fixed right-4 bottom-24 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-3xl border border-indigo-400/40 bg-[#0B1221] p-4 text-white shadow-2xl">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-amber-300">
          <BarChart3 className="h-4 w-4" />
          Live Class Poll
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {poll ? (
        <div className="mt-3 space-y-2.5">
          <p className="text-xs font-extrabold leading-snug text-white">{poll.question}</p>
          <div className="space-y-2">
            {KEYS.map((k) => {
              const count = counts[k];
              const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
              const picked = myVote === k;
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!poll.active || isHost}
                  onClick={() => onVote(poll.id, k)}
                  className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition ${
                    picked
                      ? "border-emerald-400 bg-emerald-500/20"
                      : "border-white/15 bg-white/5 hover:border-indigo-400"
                  }`}
                >
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 bg-[#2B4EFF]/35 transition-all duration-300"
                    style={{ width: `${isHost || myVote || !poll.active ? pct : 0}%` }}
                  />
                  <div className="relative flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-bold">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/15 text-[10px] font-extrabold">
                        {k}
                      </span>
                      <span className="truncate">{poll.options[k]}</span>
                      {picked && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                    </span>
                    {(isHost || myVote || !poll.active) && (
                      <span className="shrink-0 font-mono text-[10px] font-extrabold tabular-nums text-amber-300">
                        {pct}% ({count})
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400">
            <span>{totalVotes} total vote{totalVotes === 1 ? "" : "s"}</span>
            {isHost && poll.active ? (
              <button
                type="button"
                onClick={onEndPoll}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-extrabold text-white hover:bg-rose-700"
              >
                End Poll
              </button>
            ) : !poll.active ? (
              <span className="font-bold text-rose-300">Poll Ended</span>
            ) : null}
          </div>
        </div>
      ) : isHost ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onStartPoll(question.trim() || "Quick Check — Choose your answer:", {
              A: optA.trim() || "Option A",
              B: optB.trim() || "Option B",
              C: optC.trim() || "Option C",
              D: optD.trim() || "Option D",
            });
            setQuestion("");
          }}
          className="mt-3 space-y-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Question (optional for quick A/B/C/D)..."
            className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs outline-none focus:border-amber-400"
          />
          <div className="grid grid-cols-2 gap-1.5">
            {[
              ["A", optA, setOptA],
              ["B", optB, setOptB],
              ["C", optC, setOptC],
              ["D", optD, setOptD],
            ].map(([label, val, setter]) => (
              <input
                key={String(label)}
                type="text"
                value={String(val)}
                onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] outline-none focus:border-[#2B4EFF]"
              />
            ))}
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-[#2B4EFF] py-2 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
          >
            Launch Poll to Class
          </button>
        </form>
      ) : (
        <p className="py-5 text-center text-xs text-slate-400">
          No active poll right now.
        </p>
      )}
    </div>
  );
}
