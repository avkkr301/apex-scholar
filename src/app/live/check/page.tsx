"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Mic,
  RefreshCw,
  Volume2,
  Wifi,
} from "lucide-react";

export default function LiveCheckPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camStatus, setCamStatus] = useState<"idle" | "ok" | "err">("idle");
  const [micStatus, setMicStatus] = useState<"idle" | "ok" | "err">("idle");
  const [camMsg, setCamMsg] = useState("Click Run Check to test camera & microphone.");
  const [micLevel, setMicLevel] = useState(0);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);

  const stopAll = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const runCheck = useCallback(async () => {
    stopAll();
    setCamStatus("idle");
    setMicStatus("idle");
    setCamMsg("Checking devices...");

    // Measure RTT latency quickly
    const t0 = performance.now();
    fetch("/api/auth/me", { cache: "no-store" })
      .catch(() => null)
      .finally(() => setLatencyMs(Math.round(performance.now() - t0)));

    try {
      const vs = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      setCamStatus("ok");
      setCamMsg("Camera is working perfectly!");
      const tracks = [...vs.getVideoTracks()];
      try {
        const as = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        tracks.push(...as.getAudioTracks());
        setMicStatus("ok");
      } catch {
        setMicStatus("err");
      }
      const combined = new MediaStream(tracks);
      streamRef.current = combined;
      if (videoRef.current) {
        videoRef.current.srcObject = combined;
        videoRef.current.play().catch(() => null);
      }
      const list = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      setDevices(list.filter((d) => d.kind === "videoinput" || d.kind === "audioinput"));
    } catch (e) {
      setCamStatus("err");
      const name = (e as { name?: string })?.name ?? "";
      setCamMsg(
        name === "NotAllowedError"
          ? "Permission blocked. Allow Camera in your browser address bar & Windows Privacy settings."
          : name === "NotReadableError"
            ? "Camera is busy in another app (Zoom, Teams, Camera, OBS). Close it and retry."
            : "No accessible camera found. Check your laptop shutter / Fn camera key and retry."
      );
      try {
        const as = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        streamRef.current = as;
        setMicStatus("ok");
      } catch {
        setMicStatus("err");
      }
    }
  }, []);

  useEffect(() => {
    runCheck();
    return () => stopAll();
  }, [runCheck]);

  // Live microphone level bar
  useEffect(() => {
    if (micStatus !== "ok" || !streamRef.current) return;
    const at = streamRef.current.getAudioTracks()[0];
    if (!at) return;
    let ctx: AudioContext | null = null;
    let timer: number | null = null;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
      const src = ctx.createMediaStreamSource(new MediaStream([at]));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      timer = window.setInterval(() => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((s, v) => s + v, 0) / data.length;
        setMicLevel(Math.min(100, Math.round(avg * 1.8)));
      }, 100);
    } catch {
      // ignore
    }
    return () => {
      if (timer) window.clearInterval(timer);
      ctx?.close().catch(() => null);
    };
  }, [micStatus]);

  const playTestTone = () => {
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 523.25;
      gain.gain.value = 0.12;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(() => {
        osc.stop();
        ctx.close().catch(() => null);
      }, 350);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#060B18] px-4 py-8 text-white">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/dashboard?tab=live-classes"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
          </Link>
          <button
            type="button"
            onClick={runCheck}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-extrabold hover:bg-[#1E38CC]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Re-run Check
          </button>
        </div>

        <div>
          <h1 className="text-2xl font-extrabold">Pre-Class Camera &amp; Mic Check</h1>
          <p className="mt-1 text-xs text-slate-400">
            Verify your webcam, microphone, speaker, and connection before joining live classes.
          </p>
        </div>

        <div className="overflow-hidden rounded-3xl border border-white/15 bg-slate-900">
          <div className="relative aspect-video bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-cover"
            />
            {camStatus !== "ok" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/85 p-6 text-center">
                {camStatus === "err" ? (
                  <AlertTriangle className="h-8 w-8 text-amber-400" />
                ) : (
                  <Camera className="h-8 w-8 text-slate-400" />
                )}
                <p className="max-w-md text-xs font-semibold text-slate-200">{camMsg}</p>
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="flex items-center gap-2 text-xs font-extrabold">
              <Camera className="h-4 w-4 text-[#2B4EFF]" /> Camera
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold">
              {camStatus === "ok" ? (
                <span className="text-emerald-400">
                  <CheckCircle2 className="mr-1 inline h-4 w-4" /> Ready
                </span>
              ) : (
                <span className="text-amber-300">Issue detected</span>
              )}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="flex items-center gap-2 text-xs font-extrabold">
              <Mic className="h-4 w-4 text-emerald-400" /> Microphone
            </p>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-emerald-400 transition-all duration-100"
                style={{ width: `${micLevel}%` }}
              />
            </div>
            <p className="mt-1 text-[10px] text-slate-400">
              {micStatus === "ok" ? "Speak to test level bar" : "Mic unavailable"}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="flex items-center gap-2 text-xs font-extrabold">
              <Wifi className="h-4 w-4 text-cyan-400" /> Connection
            </p>
            <p className="mt-2 text-xs font-bold text-slate-200 tabular-nums">
              {latencyMs !== null ? `${latencyMs} ms response` : "Testing..."}
            </p>
            <button
              type="button"
              onClick={playTestTone}
              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold hover:bg-white/20"
            >
              <Volume2 className="h-3.5 w-3.5" /> Test Speaker
            </button>
          </div>
        </div>

        {devices.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-xs">
            <p className="font-extrabold text-slate-200">Detected Devices</p>
            <ul className="mt-2 space-y-1 text-slate-400">
              {devices.map((d, i) => (
                <li key={d.deviceId || i}>
                  <span className="font-bold text-slate-200">
                    {d.kind === "videoinput" ? "Camera" : "Mic"}:
                  </span>{" "}
                  {d.label || "Unnamed device"}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
