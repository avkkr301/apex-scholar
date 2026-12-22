"use client";

import { useEffect, useState } from "react";
import { Calculator, FileText, Trash2, X } from "lucide-react";

interface ScratchpadCalcDrawerProps {
  examId: string;
  open: boolean;
  darkMode?: boolean;
  onClose: () => void;
}

/**
 * Safe arithmetic evaluator supporting +, -, *, /, %, parentheses, and decimals.
 * Avoids eval() / Function() completely.
 */
function safeEvaluate(expr: string): string {
  const tokens = expr
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\s+/g, "");
  if (!tokens) return "";
  if (!/^[0-9+\-*/().%]+$/.test(tokens)) return "Error";

  let pos = 0;

  function parseExpression(): number {
    let val = parseTerm();
    while (pos < tokens.length && (tokens[pos] === "+" || tokens[pos] === "-")) {
      const op = tokens[pos++];
      const rhs = parseTerm();
      val = op === "+" ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parseFactor();
    while (
      pos < tokens.length &&
      (tokens[pos] === "*" || tokens[pos] === "/" || tokens[pos] === "%")
    ) {
      const op = tokens[pos++];
      const rhs = parseFactor();
      if (op === "*") val *= rhs;
      else if (op === "/") {
        if (rhs === 0) throw new Error("DIV0");
        val /= rhs;
      } else val %= rhs;
    }
    return val;
  }

  function parseFactor(): number {
    if (tokens[pos] === "+") {
      pos++;
      return parseFactor();
    }
    if (tokens[pos] === "-") {
      pos++;
      return -parseFactor();
    }
    if (tokens[pos] === "(") {
      pos++;
      const inner = parseExpression();
      if (tokens[pos] === ")") pos++;
      return inner;
    }
    const start = pos;
    while (pos < tokens.length && /[0-9.]/.test(tokens[pos])) pos++;
    if (start === pos) throw new Error("SYNTAX");
    const num = Number(tokens.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error("NAN");
    return num;
  }

  try {
    const result = parseExpression();
    if (pos !== tokens.length || !Number.isFinite(result)) return "Error";
    return Number(result.toFixed(8)).toString();
  } catch {
    return "Error";
  }
}

const CALC_BUTTONS = [
  "(", ")", "C", "⌫",
  "7", "8", "9", "÷",
  "4", "5", "6", "×",
  "1", "2", "3", "−",
  "0", ".", "%", "+",
];

export function ScratchpadCalcDrawer({
  examId,
  open,
  darkMode = false,
  onClose,
}: ScratchpadCalcDrawerProps) {
  const storageKey = `exam_scratchpad_${examId}`;
  const [tab, setTab] = useState<"calc" | "notes">("calc");
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState("");
  const [notes, setNotes] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem(storageKey) ?? "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, notes);
    } catch {
      // ignore storage quota errors
    }
  }, [notes, storageKey]);

  if (!open) return null;

  const handleCalcKey = (key: string) => {
    if (key === "C") {
      setExpr("");
      setResult("");
    } else if (key === "⌫") {
      setExpr((prev) => prev.slice(0, -1));
      setResult("");
    } else {
      setExpr((prev) => prev + key);
    }
  };

  const handleEquals = () => {
    const out = safeEvaluate(expr);
    setResult(out);
    if (out && out !== "Error") setExpr(out);
  };

  const panelCls = darkMode
    ? "bg-slate-900 border-slate-700 text-slate-100"
    : "bg-white border-slate-200 text-[#0B1221]";

  return (
    <div
      className={`fixed bottom-4 right-4 z-40 w-[310px] overflow-hidden rounded-2xl border shadow-2xl ${panelCls}`}
    >
      <div
        className={`flex items-center justify-between border-b px-3 py-2.5 ${
          darkMode ? "border-slate-700 bg-slate-800" : "border-slate-200 bg-slate-50"
        }`}
      >
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab("calc")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
              tab === "calc"
                ? "bg-[#2B4EFF] text-white"
                : darkMode
                  ? "text-slate-300 hover:bg-slate-700"
                  : "text-slate-600 hover:bg-slate-200"
            }`}
          >
            <Calculator className="h-3.5 w-3.5" /> Calc
          </button>
          <button
            type="button"
            onClick={() => setTab("notes")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
              tab === "notes"
                ? "bg-[#2B4EFF] text-white"
                : darkMode
                  ? "text-slate-300 hover:bg-slate-700"
                  : "text-slate-600 hover:bg-slate-200"
            }`}
          >
            <FileText className="h-3.5 w-3.5" /> Scratchpad
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-500/20"
          aria-label="Close tools"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {tab === "calc" ? (
        <div className="p-3 space-y-2.5">
          <div
            className={`rounded-xl border p-2.5 text-right font-mono ${
              darkMode ? "border-slate-700 bg-slate-950" : "border-slate-200 bg-slate-50"
            }`}
          >
            <div className="min-h-[20px] truncate text-xs text-slate-400">
              {expr || "0"}
            </div>
            <div className="min-h-[26px] truncate text-lg font-extrabold">
              {result || expr || "0"}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {CALC_BUTTONS.map((btn) => (
              <button
                key={btn}
                type="button"
                onClick={() => handleCalcKey(btn)}
                className={`h-9 rounded-xl font-mono text-xs font-bold transition ${
                  ["+", "−", "×", "÷", "%"].includes(btn)
                    ? "bg-indigo-100 text-[#2B4EFF] hover:bg-indigo-200"
                    : btn === "C"
                      ? "bg-rose-100 text-rose-700 hover:bg-rose-200"
                      : darkMode
                        ? "bg-slate-800 text-slate-100 hover:bg-slate-700"
                        : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                }`}
              >
                {btn}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleEquals}
            className="w-full rounded-xl bg-[#2B4EFF] py-2 font-mono text-sm font-extrabold text-white hover:bg-[#1E38CC]"
          >
            = Evaluate
          </button>
        </div>
      ) : (
        <div className="p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Auto-saved locally</span>
            {notes && (
              <button
                type="button"
                onClick={() => setNotes("")}
                className="inline-flex items-center gap-1 font-semibold text-rose-500 hover:underline"
              >
                <Trash2 className="h-3 w-3" /> Clear
              </button>
            )}
          </div>
          <textarea
            rows={8}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Write rough equations, logic trees, or elimination notes here..."
            className={`w-full resize-none rounded-xl border p-2.5 font-mono text-xs outline-none focus:border-[#2B4EFF] ${
              darkMode
                ? "border-slate-700 bg-slate-950 text-slate-100 placeholder-slate-500"
                : "border-slate-200 bg-slate-50 text-[#0B1221]"
            }`}
          />
          <p className="text-[10px] text-slate-400">
            Staying inside this tab prevents accidental focus-loss strikes.
          </p>
        </div>
      )}
    </div>
  );
}
