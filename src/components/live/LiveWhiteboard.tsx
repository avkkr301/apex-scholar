"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Eraser, Pen, Trash2, X } from "lucide-react";

export interface WhiteboardStroke {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  size: number;
}

interface LiveWhiteboardProps {
  canDraw: boolean;
  onEmitStroke: (stroke: WhiteboardStroke) => void;
  onEmitClear: () => void;
  onClose?: () => void;
  incomingStrokeRef: React.MutableRefObject<((stroke: WhiteboardStroke) => void) | null>;
  incomingClearRef: React.MutableRefObject<(() => void) | null>;
}

const COLORS = ["#FFFFFF", "#FBBF24", "#38BDF8", "#34D399", "#F87171", "#0B1221"];

export function LiveWhiteboard({
  canDraw,
  onEmitStroke,
  onEmitClear,
  onClose,
  incomingStrokeRef,
  incomingClearRef,
}: LiveWhiteboardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const [color, setColor] = useState("#FBBF24");
  const [size, setSize] = useState(3);
  const [eraser, setEraser] = useState(false);

  const drawSegment = (s: WhiteboardStroke) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(s.x0 * canvas.width, s.y0 * canvas.height);
    ctx.lineTo(s.x1 * canvas.width, s.y1 * canvas.height);
    ctx.stroke();
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    clearCanvas();
    incomingStrokeRef.current = drawSegment;
    incomingClearRef.current = clearCanvas;
    return () => {
      incomingStrokeRef.current = null;
      incomingClearRef.current = null;
    };
  }, [incomingStrokeRef, incomingClearRef]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastRef.current = getNormPoint(e);
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw || !drawingRef.current || !lastRef.current) return;
    const next = getNormPoint(e);
    const stroke: WhiteboardStroke = {
      x0: lastRef.current.x,
      y0: lastRef.current.y,
      x1: next.x,
      y1: next.y,
      color: eraser ? "#0F172A" : color,
      size: eraser ? size * 6 : size,
    };
    lastRef.current = next;
    drawSegment(stroke);
    onEmitStroke(stroke);
  };

  const onUp = () => {
    drawingRef.current = false;
    lastRef.current = null;
  };

  const downloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `whiteboard-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-indigo-400/40 bg-[#0F172A] shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B1221] px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-amber-300">
            Live Whiteboard {!canDraw ? "(View Only)" : ""}
          </span>
          {canDraw && (
            <>
              <div className="flex items-center gap-1 rounded-xl bg-white/5 px-1.5 py-1">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setEraser(false);
                      setColor(c);
                    }}
                    className={`h-5 w-5 rounded-full border-2 transition ${
                      !eraser && color === c ? "scale-110 border-white" : "border-white/20"
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setEraser(false)}
                className={`rounded-lg p-1.5 ${
                  !eraser ? "bg-[#2B4EFF] text-white" : "bg-white/5 text-slate-300"
                }`}
                title="Pen"
              >
                <Pen className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setEraser(true)}
                className={`rounded-lg p-1.5 ${
                  eraser ? "bg-amber-400 text-[#0B1221]" : "bg-white/5 text-slate-300"
                }`}
                title="Eraser"
              >
                <Eraser className="h-3.5 w-3.5" />
              </button>
              <select
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-bold text-white outline-none"
              >
                <option value={2} className="bg-[#0B1221]">Thin</option>
                <option value={4} className="bg-[#0B1221]">Medium</option>
                <option value={7} className="bg-[#0B1221]">Thick</option>
              </select>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={downloadPng}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20"
            title="Save whiteboard image"
          >
            <Download className="h-3.5 w-3.5" /> Save
          </button>
          {canDraw && (
            <button
              type="button"
              onClick={() => {
                clearCanvas();
                onEmitClear();
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600/20 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-600/40"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-300 hover:bg-white/10"
              title="Close Whiteboard"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="relative min-h-[260px] flex-1 touch-none">
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={onUp}
          className={`h-full w-full object-contain ${canDraw ? "cursor-crosshair" : "cursor-default"}`}
        />
      </div>
    </div>
  );
}
