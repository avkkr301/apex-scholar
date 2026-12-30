"use client";

import { useState } from "react";
import { Loader2, Star, X } from "lucide-react";

export function ClassFeedbackModal({
  open,
  classId,
  classTitle,
  onDone,
}: {
  open: boolean;
  classId: string;
  classTitle: string;
  onDone: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await fetch(`/api/live-classes/${classId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment }),
      }).catch(() => null);
    } finally {
      setSaving(false);
      onDone();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#0B1221] p-6 text-center text-white shadow-2xl"
      >
        <div className="flex justify-end">
          <button type="button" onClick={onDone} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <h3 className="text-lg font-extrabold">Rate This Live Class</h3>
        <p className="mt-1 text-xs text-slate-400">{classTitle}</p>

        <div className="my-5 flex justify-center gap-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              className="transition hover:scale-110"
              aria-label={`Rate ${star} stars`}
            >
              <Star
                className={`h-8 w-8 ${
                  star <= rating ? "fill-amber-400 text-amber-400" : "text-slate-600"
                }`}
              />
            </button>
          ))}
        </div>

        <textarea
          rows={2}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Optional feedback for your teacher..."
          className="w-full rounded-xl border border-white/15 bg-white/5 p-3 text-xs outline-none focus:border-amber-400"
        />

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onDone}
            className="flex-1 rounded-xl border border-white/15 py-2.5 text-xs font-bold text-slate-300"
          >
            Skip
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2.5 text-xs font-extrabold text-[#0B1221]"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Submit Rating
          </button>
        </div>
      </form>
    </div>
  );
}
