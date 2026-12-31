"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Camera,
  Check,
  Circle,
  Copy,
  Eye,
  EyeOff,
  Hand,
  LayoutGrid,
  Loader2,
  Lock,
  Maximize2,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Move,
  PenTool,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Smile,
  Square,
  SwitchCamera,
  Unlock,
  UserX,
  Users,
  Video,
  VideoOff,
  Volume2,
  Wifi,
  X,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { EndClassConfirmModal } from "./EndClassConfirmModal";
import { SessionSummaryModal, type SessionSummaryData } from "./SessionSummaryModal";
import { LiveWhiteboard, type WhiteboardStroke } from "./LiveWhiteboard";
import { LivePollPanel, type LivePollState } from "./LivePollPanel";
import { ClassFeedbackModal } from "./ClassFeedbackModal";
import type { LiveClass, LiveClassStatus, UserRole } from "@/lib/types";

interface ViewerInfo {
  userId: string;
  name: string;
  college: string;
  role: UserRole;
  canHost: boolean;
}

interface LiveClassroomProps {
  initialClass: LiveClass;
  viewer: ViewerInfo;
}

interface PeerState {
  peerId: string; // unique tab session ID
  userId: string;
  name: string;
  college: string;
  isHost: boolean;
  micOn: boolean;
  camOn: boolean;
  speaking: boolean;
  handRaised: boolean;
  stream: MediaStream | null;
  connectionState: string;
  networkQuality?: "good" | "fair" | "poor";
}

interface ChatMessage {
  id: string;
  senderName: string;
  isHost: boolean;
  text: string;
  ts: string;
}

interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
  leftPct: number;
}

type PipCorner = "bottom-left" | "top-left" | "bottom-right" | "top-right" | "hidden";

const TEACHER_CHAT_SNIPPETS = [
  "Please solve Q1–Q5 in your notebook.",
  "Drop your doubts in chat — I'll review them shortly.",
  "Formula: Speed = Distance / Time",
  "Next live class tomorrow at the same time IST.",
];

const REACTION_EMOJIS = ["👍", "👏", "❓", "🔥"] as const;

interface RosterStudent {
  peerId: string;
  name: string;
  college: string;
  micOn: boolean;
  speaking: boolean;
  handRaised: boolean;
}

interface HostStreamsMeta {
  camStreamId: string | null;
  screenStreamId: string | null;
  screenSharing: boolean;
  spotlightStreamId: string | null;
  spotlightPeerId: string | null;
  spotlightName: string | null;
}

function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
  ];
  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL?.trim();
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      username: process.env.NEXT_PUBLIC_TURN_USERNAME?.trim() || undefined,
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL?.trim() || undefined,
    });
  }
  return servers;
}

/** Auto-attaches a MediaStream to a <video> element safely on mobile & desktop. */
function StreamVideo({
  stream,
  muted = false,
  mirrored = false,
  className = "",
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      const p = el.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          // Autoplay might be blocked until user interaction
        });
      }
    }
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className={`${mirrored ? "-scale-x-100" : ""} ${className}`}
    />
  );
}

/** Creates a lightweight Web Audio RMS volume monitor for speaking detection. */
function attachSpeakingMonitor(
  stream: MediaStream,
  onSpeakingChange: (speaking: boolean) => void
): () => void {
  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length === 0) return () => {};

  let ctx: AudioContext | null = null;
  let timer: number | null = null;
  let lastSpeaking = false;
  let lastLoudAt = 0;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return () => {};
    ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(new MediaStream([audioTracks[0]!]));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.6;
    source.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);
    timer = window.setInterval(() => {
      const track = audioTracks[0];
      if (!track || !track.enabled || track.readyState !== "live") {
        if (lastSpeaking) {
          lastSpeaking = false;
          onSpeakingChange(false);
        }
        return;
      }
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => null);
      }
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        sum += data[i]!;
      }
      const avg = sum / data.length;
      const now = Date.now();
      if (avg > 18) {
        lastLoudAt = now;
      }
      const isSpeaking = now - lastLoudAt < 650 && avg > 10 ? true : now - lastLoudAt < 450;
      if (isSpeaking !== lastSpeaking) {
        lastSpeaking = isSpeaking;
        onSpeakingChange(isSpeaking);
      }
    }, 90);
  } catch {
    return () => {};
  }

  return () => {
    if (timer !== null) window.clearInterval(timer);
    if (ctx) ctx.close().catch(() => null);
  };
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function classifyMediaError(err: unknown, kind: "camera" | "microphone" | "media"): string {
  const e = err as { name?: string; message?: string } | null;
  const name = (e?.name ?? "").toLowerCase();
  const msg = (e?.message ?? "").toLowerCase();
  const label = kind === "camera" ? "Camera" : kind === "microphone" ? "Microphone" : "Camera & Microphone";

  if (name === "notallowederror" || name === "permissiondeniederror" || msg.includes("denied") || msg.includes("permission")) {
    return `${label} permission is blocked. Click the lock/camera icon in your browser address bar, set ${label} to Allow, and check Windows Settings → Privacy & security → ${kind === "microphone" ? "Microphone" : "Camera"}.`;
  }
  if (name === "securityerror") {
    return `${label} requires a secure HTTPS connection (or localhost).`;
  }
  if (name === "notreadableerror" || name === "trackstarterror" || msg.includes("could not start") || msg.includes("in use") || msg.includes("busy")) {
    return `${label} is already in use by another app or tab (Zoom, Teams, Camera app, OBS, etc.). Close it and click Retry.`;
  }
  if (name === "overconstrainederror" || name === "constraintnotsatisfiederror") {
    return `${label} rejected the video resolution setting. Click Retry or choose another camera from the dropdown.`;
  }
  if (name === "notfounderror" || name === "devicesnotfounderror" || msg.includes("requested device not found")) {
    return `${label} was not found by the browser. Check your laptop's physical camera shutter / Fn camera key, Windows Privacy settings, or select a different device.`;
  }
  if (name === "aborterror") {
    return `${label} startup was interrupted. Please click Retry.`;
  }
  return `Unable to start ${label.toLowerCase()}. Close other apps using it and click Retry.`;
}

function isLowPriorityCameraLabel(label: string): boolean {
  return /\b(ir|infrared|depth|virtual|obs|snap|manycam|splitcam|droidcam|ndi)\b/i.test(label);
}

function rankVideoDevices(devices: MediaDeviceInfo[]): MediaDeviceInfo[] {
  return [...devices].sort((a, b) => {
    const aLow = isLowPriorityCameraLabel(a.label) ? 1 : 0;
    const bLow = isLowPriorityCameraLabel(b.label) ? 1 : 0;
    return aLow - bLow;
  });
}

export function LiveClassroom({ initialClass, viewer }: LiveClassroomProps) {
  const router = useRouter();
  const isHost = viewer.canHost;
  const backHref =
    viewer.role === "admin"
      ? "/admin"
      : viewer.role === "teacher"
        ? "/teacher"
        : "/dashboard";

  // Unique per-tab signaling ID so refreshing or switching device never collides
  const peerIdRef = useRef<string>(
    `${viewer.userId}-${Math.random().toString(36).slice(2, 8)}`
  );

  const [liveClass, setLiveClass] = useState<LiveClass>(initialClass);
  const [phase, setPhase] = useState<"lobby" | "room">("lobby");
  const [joining, setJoining] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [connStatus, setConnStatus] = useState<"idle" | "connecting" | "connected" | "error">("idle");
  const [copiedLink, setCopiedLink] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [endClassModalOpen, setEndClassModalOpen] = useState(false);
  const [endClassError, setEndClassError] = useState<string | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryData, setSummaryData] = useState<SessionSummaryData | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [roomLocked, setRoomLocked] = useState(Boolean(initialClass.isLocked));
  const [kickedNotice, setKickedNotice] = useState<string | null>(null);
  const [audioOnlySaver, setAudioOnlySaver] = useState(false);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [activePoll, setActivePoll] = useState<LivePollState | null>(null);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recStreamRef = useRef<MediaStream | null>(null);
  const wbStrokeHandlerRef = useRef<((s: WhiteboardStroke) => void) | null>(null);
  const wbClearHandlerRef = useRef<(() => void) | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>(getIceServers());
  const [turnActive, setTurnActive] = useState(false);
  const [audioBlockedNotice, setAudioBlockedNotice] = useState(false);
  const [announcementBanner, setAnnouncementBanner] = useState<string | null>(
    initialClass.courseAnnouncement ?? null
  );
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announceDraft, setAnnounceDraft] = useState("");
  const [saveAnnounceToCourse, setSaveAnnounceToCourse] = useState(true);
  const [sendingAnnounce, setSendingAnnounce] = useState(false);

  // Device lists & selection (laptop multi-cam / IR cam / USB headset support)
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>("");
  const [selectedAudioId, setSelectedAudioId] = useState<string>("");
  const selectedVideoIdRef = useRef("");
  const selectedAudioIdRef = useRef("");
  selectedVideoIdRef.current = selectedVideoId;
  selectedAudioIdRef.current = selectedAudioId;
  const acquireLockRef = useRef(false);
  const iceLoadedRef = useRef(false);

  // Pre-fetch TURN/ICE credentials in the background while user is still in the lobby!
  useEffect(() => {
    if (iceLoadedRef.current) return;
    iceLoadedRef.current = true;
    fetch("/api/live-classes/ice-servers", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) return;
        const j = await r.json().catch(() => ({}));
        if (Array.isArray(j.iceServers) && j.iceServers.length > 0) {
          iceServersRef.current = j.iceServers as RTCIceServer[];
          setTurnActive(Boolean(j.turnConfigured));
        }
      })
      .catch(() => null);
  }, []);

  // Local media state
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [screenSharing, setScreenSharing] = useState(false);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const spotlightSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const spotlightRelayStreamRef = useRef<MediaStream | null>(null);
  const [sharedSpeakerPeerId, setSharedSpeakerPeerId] = useState<string | null>(null);
  const [autoShareSpeaker, setAutoShareSpeaker] = useState(false);
  const sharedSpeakerPeerIdRef = useRef<string | null>(null);
  sharedSpeakerPeerIdRef.current = sharedSpeakerPeerId;

  // Student-side dual-stream & privacy-first roster state
  const hostStreamsMapRef = useRef<Map<string, MediaStream>>(new Map());
  const [hostStreamsMeta, setHostStreamsMeta] = useState<HostStreamsMeta>({
    camStreamId: null,
    screenStreamId: null,
    screenSharing: false,
    spotlightStreamId: null,
    spotlightPeerId: null,
    spotlightName: null,
  });
  const hostStreamsMetaRef = useRef<HostStreamsMeta>(hostStreamsMeta);
  hostStreamsMetaRef.current = hostStreamsMeta;
  const [remoteHostCamStream, setRemoteHostCamStream] = useState<MediaStream | null>(null);
  const [remoteHostScreenStream, setRemoteHostScreenStream] = useState<MediaStream | null>(null);
  const [remoteSpotlightStream, setRemoteSpotlightStream] = useState<MediaStream | null>(null);
  const [classRoster, setClassRoster] = useState<RosterStudent[]>([]);
  const [rosterOpen, setRosterOpen] = useState(true);
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setRosterOpen(false);
    }
  }, []);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [handRaised, setHandRaised] = useState(false);

  // Remote participants map (student tiles for teacher; host tile for student)
  const [peers, setPeers] = useState<Record<string, PeerState>>({});
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const remoteMonitorsRef = useRef<Map<string, () => void>>(new Map());
  const localMonitorCleanupRef = useRef<(() => void) | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);

  // Teacher spotlight view: click any student tile to view large!
  const [spotlightPeerId, setSpotlightPeerId] = useState<string | null>(null);
  const [compactGrid, setCompactGrid] = useState(false);

  // Chat drawer
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [unreadChat, setUnreadChat] = useState(0);
  const chatOpenRef = useRef(false);
  chatOpenRef.current = chatOpen;

  // Classroom UX upgrades: reactions, hand-raise queue, mute-on-join, PiP corner, fullscreen, reconnect
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [handQueue, setHandQueue] = useState<Array<{ peerId: string; name: string; ts: number }>>([]);
  const [muteOnJoin, setMuteOnJoin] = useState(false);
  const muteOnJoinRef = useRef(false);
  muteOnJoinRef.current = muteOnJoin;
  const [teacherPipCorner, setTeacherPipCorner] = useState<PipCorner>("bottom-left");
  const [reconnecting, setReconnecting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hadConnectedOnceRef = useRef(false);

  // Track fullscreen state changes cleanly
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleStageFullscreen = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => null);
    } else {
      el.requestFullscreen().catch(() => null);
    }
  }, []);

  const cycleTeacherPip = useCallback(() => {
    const order: PipCorner[] = ["bottom-left", "top-left", "top-right", "bottom-right", "hidden"];
    setTeacherPipCorner((cur) => order[(order.indexOf(cur) + 1) % order.length]!);
  }, []);

  const spawnReaction = useCallback((emoji: string, senderName: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const leftPct = 12 + Math.floor(Math.random() * 72);
    setReactions((prev) => [...prev.slice(-14), { id, emoji, senderName, leftPct }]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 3200);
  }, []);

  // Keep latest local media state in refs for signaling callbacks
  const micOnRef = useRef(micOn);
  const camOnRef = useRef(camOn);
  const speakingRef = useRef(localSpeaking);
  const handRef = useRef(handRaised);
  micOnRef.current = micOn;
  camOnRef.current = camOn;
  speakingRef.current = localSpeaking;
  handRef.current = handRaised;

  // Escape key exits spotlight view or closes end-class modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSpotlightPeerId(null);
        setEndClassModalOpen((open) => (updatingStatus ? open : false));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [updatingStatus]);

  const broadcast = useCallback(
    (event: string, payload: Record<string, unknown>) => {
      const ch = channelRef.current;
      if (!ch) return;
      ch.send({
        type: "broadcast",
        event,
        payload: {
          ...payload,
          fromPeerId: peerIdRef.current,
          userId: viewer.userId,
          name: viewer.name,
          college: viewer.college,
          isHost,
        },
      }).catch(() => null);
    },
    [viewer.userId, viewer.name, viewer.college, isHost]
  );

  // Enumerate cameras & microphones cleanly
  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const vids = rankVideoDevices(list.filter((d) => d.kind === "videoinput"));
      const auds = list.filter((d) => d.kind === "audioinput");
      setVideoDevices(vids);
      setAudioDevices(auds);
    } catch {
      // ignore enumeration failure
    }
  }, []);

  // Listen for USB webcam / headset plug & unplug live
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.addEventListener) return;
    const onDeviceChange = () => {
      refreshDevices();
    };
    navigator.mediaDevices.addEventListener("devicechange", onDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener("devicechange", onDeviceChange);
    };
  }, [refreshDevices]);

  // Robust laptop & mobile camera/mic acquisition with multi-step fallback chain
  // (Prevents OverconstrainedError / IR camera / mic failure / DirectShow lock from showing "camera not found")
  const acquireMedia = useCallback(
    async (
      mode: "user" | "environment" = "user",
      wantVideo = true,
      wantAudio = true,
      opts?: { videoDeviceId?: string; audioDeviceId?: string; releaseExisting?: boolean }
    ) => {
      setMediaError(null);
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setMediaError(
          "Your browser does not support live camera/mic access. Use Chrome, Edge, or Safari over HTTPS."
        );
        return null;
      }

      if (opts?.releaseExisting && localStreamRef.current) {
        if (wantVideo) {
          localStreamRef.current.getVideoTracks().forEach((t) => t.stop());
        }
        if (wantAudio) {
          localStreamRef.current.getAudioTracks().forEach((t) => t.stop());
        }
        // Small tick so Windows DirectShow releases exclusive camera lock cleanly
        await new Promise((r) => setTimeout(r, 120));
      }

      setMediaLoading(true);
      try {
        const videoDeviceId = opts?.videoDeviceId ?? selectedVideoIdRef.current;
        const audioDeviceId = opts?.audioDeviceId ?? selectedAudioIdRef.current;

        const preferredVideoConstraints: MediaTrackConstraints = videoDeviceId
          ? {
              deviceId: { exact: videoDeviceId },
              width: { ideal: isHost ? 1280 : 640 },
              height: { ideal: isHost ? 720 : 480 },
              frameRate: { ideal: isHost ? 24 : 20 },
            }
          : {
              facingMode: { ideal: mode },
              width: { ideal: isHost ? 1280 : 640 },
              height: { ideal: isHost ? 720 : 480 },
              frameRate: { ideal: isHost ? 24 : 20 },
            };

        const preferredAudioConstraints: MediaTrackConstraints = audioDeviceId
          ? {
              deviceId: { exact: audioDeviceId },
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            };

        // Fast path: try combined stream with soft ideal constraints (NO hard max caps!)
        if (wantVideo && wantAudio) {
          try {
            const combined = await navigator.mediaDevices.getUserMedia({
              video: preferredVideoConstraints,
              audio: preferredAudioConstraints,
            });
            await refreshDevices();
            const vt = combined.getVideoTracks()[0];
            const at = combined.getAudioTracks()[0];
            if (vt) setSelectedVideoId(vt.getSettings().deviceId ?? videoDeviceId);
            if (at) setSelectedAudioId(at.getSettings().deviceId ?? audioDeviceId);
            return combined;
          } catch (combinedErr) {
            const errName = ((combinedErr as { name?: string })?.name ?? "").toLowerCase();
            if (errName === "securityerror") {
              setMediaError(classifyMediaError(combinedErr, "media"));
              return null;
            }
            // Fall through to independent video + audio acquisition!
          }
        }

        // Independent Video Acquisition with progressive fallbacks
        let videoTrack: MediaStreamTrack | null = null;
        let videoErr: unknown = null;
        if (wantVideo) {
          const videoAttempts: Array<MediaTrackConstraints | true> = [
            preferredVideoConstraints,
            videoDeviceId ? { deviceId: { exact: videoDeviceId } } : true,
            true,
          ];
          // Avoid duplicate attempts
          const seen = new Set<string>();
          for (const vConstraint of videoAttempts) {
            const key = JSON.stringify(vConstraint);
            if (seen.has(key)) continue;
            seen.add(key);
            try {
              const vs = await navigator.mediaDevices.getUserMedia({
                video: vConstraint,
                audio: false,
              });
              const t = vs.getVideoTracks()[0];
              if (t) {
                videoTrack = t;
                break;
              }
            } catch (e) {
              videoErr = e;
              const n = ((e as { name?: string })?.name ?? "").toLowerCase();
              if (n === "notallowederror" || n === "permissiondeniederror" || n === "securityerror") {
                break;
              }
            }
          }

          // Final video fallback: enumerate & try each real camera explicitly (skips Windows IR cam first)
          if (!videoTrack) {
            const n = ((videoErr as { name?: string })?.name ?? "").toLowerCase();
            if (n !== "notallowederror" && n !== "permissiondeniederror" && n !== "securityerror") {
              try {
                const all = await navigator.mediaDevices.enumerateDevices();
                const cams = rankVideoDevices(all.filter((d) => d.kind === "videoinput"));
                for (const cam of cams) {
                  if (!cam.deviceId) continue;
                  try {
                    const vs = await navigator.mediaDevices.getUserMedia({
                      video: { deviceId: { exact: cam.deviceId } },
                      audio: false,
                    });
                    const t = vs.getVideoTracks()[0];
                    if (t) {
                      videoTrack = t;
                      videoErr = null;
                      break;
                    }
                  } catch (e) {
                    videoErr = e;
                  }
                }
              } catch {
                // ignore enumerate failure
              }
            }
          }
        }

        // Independent Audio Acquisition with progressive fallbacks
        let audioTrack: MediaStreamTrack | null = null;
        let audioErr: unknown = null;
        if (wantAudio) {
          const audioAttempts: Array<MediaTrackConstraints | true> = [
            preferredAudioConstraints,
            audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true,
            true,
          ];
          const seen = new Set<string>();
          for (const aConstraint of audioAttempts) {
            const key = JSON.stringify(aConstraint);
            if (seen.has(key)) continue;
            seen.add(key);
            try {
              const as = await navigator.mediaDevices.getUserMedia({
                audio: aConstraint,
                video: false,
              });
              const t = as.getAudioTracks()[0];
              if (t) {
                audioTrack = t;
                break;
              }
            } catch (e) {
              audioErr = e;
              const n = ((e as { name?: string })?.name ?? "").toLowerCase();
              if (n === "notallowederror" || n === "permissiondeniederror" || n === "securityerror") {
                break;
              }
            }
          }
        }

        await refreshDevices();

        if (!videoTrack && !audioTrack) {
          if (wantVideo && videoErr) {
            setMediaError(classifyMediaError(videoErr, "camera"));
          } else if (wantAudio && audioErr) {
            setMediaError(classifyMediaError(audioErr, "microphone"));
          } else {
            setMediaError("Unable to access camera or microphone. Please check permissions and click Retry.");
          }
          if (wantVideo) setCamOn(false);
          if (wantAudio) setMicOn(false);
          return null;
        }

        const tracks: MediaStreamTrack[] = [];
        if (videoTrack) {
          tracks.push(videoTrack);
          setSelectedVideoId(videoTrack.getSettings().deviceId ?? videoDeviceId);
        } else if (wantVideo) {
          setCamOn(false);
          setMediaError(
            `${classifyMediaError(videoErr, "camera")} Joined with microphone only.`
          );
        }
        if (audioTrack) {
          tracks.push(audioTrack);
          setSelectedAudioId(audioTrack.getSettings().deviceId ?? audioDeviceId);
        } else if (wantAudio) {
          setMicOn(false);
          setMediaError(
            `${classifyMediaError(audioErr, "microphone")} Camera is still working.`
          );
        }

        return new MediaStream(tracks);
      } finally {
        setMediaLoading(false);
      }
    },
    [isHost, refreshDevices]
  );

  // Start lobby preview on mount (guarded against React StrictMode overlapping calls)
  useEffect(() => {
    let cancelled = false;
    if (acquireLockRef.current) return;
    acquireLockRef.current = true;
    refreshDevices();
    acquireMedia("user", true, true).then((stream) => {
      acquireLockRef.current = false;
      if (cancelled) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }
      if (stream) {
        localStreamRef.current = stream;
        setLocalStream(stream);
      }
    });
    return () => {
      cancelled = true;
      acquireLockRef.current = false;
    };
  }, [acquireMedia, refreshDevices]);

  // Replace or add a track in localStream + all active RTCPeerConnections
  const applyLocalTrack = useCallback((newTrack: MediaStreamTrack, kind: "video" | "audio") => {
    const ls = localStreamRef.current;
    if (ls) {
      ls.getTracks()
        .filter((t) => t.kind === kind && t !== newTrack)
        .forEach((old) => {
          ls.removeTrack(old);
          old.stop();
        });
      ls.addTrack(newTrack);
      setLocalStream(new MediaStream(ls.getTracks()));
    } else {
      const fresh = new MediaStream([newTrack]);
      localStreamRef.current = fresh;
      setLocalStream(fresh);
    }

    pcsRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === kind);
      if (sender) {
        sender.replaceTrack(newTrack).catch(() => null);
      } else if (localStreamRef.current) {
        try {
          pc.addTrack(newTrack, localStreamRef.current);
        } catch {
          // ignore
        }
      }
    });
  }, []);

  // Retry Camera & Mic cleanly (releases stale DirectShow locks first)
  const retryMedia = useCallback(async () => {
    const fresh = await acquireMedia(facingMode, true, true, {
      videoDeviceId: selectedVideoIdRef.current || undefined,
      audioDeviceId: selectedAudioIdRef.current || undefined,
      releaseExisting: true,
    });
    if (!fresh) return;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = fresh;
    setLocalStream(fresh);
    const hasVideo = fresh.getVideoTracks().length > 0;
    const hasAudio = fresh.getAudioTracks().length > 0;
    setCamOn(hasVideo);
    setMicOn(hasAudio);
    fresh.getVideoTracks().forEach((vt) => {
      pcsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) sender.replaceTrack(vt).catch(() => null);
      });
    });
    fresh.getAudioTracks().forEach((at) => {
      pcsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === "audio");
        if (sender) sender.replaceTrack(at).catch(() => null);
      });
    });
    broadcast("state", {
      micOn: hasAudio,
      camOn: hasVideo,
      speaking: false,
      handRaised: handRef.current,
    });
  }, [acquireMedia, facingMode, broadcast]);

  // Switch active camera from dropdown (laptop webcams / USB / virtual)
  const switchVideoDevice = useCallback(
    async (deviceId: string) => {
      setSelectedVideoId(deviceId);
      const fresh = await acquireMedia(facingMode, true, false, {
        videoDeviceId: deviceId || undefined,
        releaseExisting: true,
      });
      const vt = fresh?.getVideoTracks()[0];
      if (!vt) return;
      applyLocalTrack(vt, "video");
      setCamOn(true);
      broadcast("state", {
        micOn: micOnRef.current,
        camOn: true,
        speaking: speakingRef.current,
        handRaised: handRef.current,
      });
    },
    [acquireMedia, applyLocalTrack, broadcast, facingMode]
  );

  // Switch active microphone from dropdown
  const switchAudioDevice = useCallback(
    async (deviceId: string) => {
      setSelectedAudioId(deviceId);
      const fresh = await acquireMedia(facingMode, false, true, {
        audioDeviceId: deviceId || undefined,
        releaseExisting: true,
      });
      const at = fresh?.getAudioTracks()[0];
      if (!at) return;
      applyLocalTrack(at, "audio");
      setMicOn(true);
      broadcast("state", {
        micOn: true,
        camOn: camOnRef.current,
        speaking: speakingRef.current,
        handRaised: handRef.current,
      });
    },
    [acquireMedia, applyLocalTrack, broadcast, facingMode]
  );

  // Monitor local microphone volume -> updates own RED speaking border & broadcasts to room
  useEffect(() => {
    if (localMonitorCleanupRef.current) {
      localMonitorCleanupRef.current();
      localMonitorCleanupRef.current = null;
    }
    if (!localStream || phase !== "room") {
      setLocalSpeaking(false);
      return;
    }
    localMonitorCleanupRef.current = attachSpeakingMonitor(localStream, (sp) => {
      setLocalSpeaking(sp);
      broadcast("state", {
        micOn: micOnRef.current,
        camOn: camOnRef.current,
        speaking: sp,
        handRaised: handRef.current,
      });
    });
    return () => {
      localMonitorCleanupRef.current?.();
      localMonitorCleanupRef.current = null;
    };
  }, [localStream, phase, broadcast]);

  // Clean up a single peer connection
  const removePeer = useCallback((remotePeerId: string) => {
    const pc = pcsRef.current.get(remotePeerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      pcsRef.current.delete(remotePeerId);
    }
    screenSendersRef.current.delete(remotePeerId);
    spotlightSendersRef.current.delete(remotePeerId);
    pendingIceRef.current.delete(remotePeerId);
    const stopMon = remoteMonitorsRef.current.get(remotePeerId);
    if (stopMon) {
      stopMon();
      remoteMonitorsRef.current.delete(remotePeerId);
    }
    setPeers((prev) => {
      if (!prev[remotePeerId]) return prev;
      const next = { ...prev };
      delete next[remotePeerId];
      return next;
    });
    setSpotlightPeerId((cur) => (cur === remotePeerId ? null : cur));
    setHandQueue((prev) => prev.filter((h) => h.peerId !== remotePeerId));
  }, []);

  // Create/get RTCPeerConnection for a remote peer
  const ensurePeerConnection = useCallback(
    (
      remotePeerId: string,
      meta: { userId: string; name: string; college: string; isHost: boolean }
    ) => {
      const existing = pcsRef.current.get(remotePeerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      pcsRef.current.set(remotePeerId, pc);

      // Attach local camera & mic tracks
      const ls = localStreamRef.current;
      if (ls) {
        ls.getTracks().forEach((track) => {
          pc.addTrack(track, ls);
        });
      }

      // Host dual-stream: if already sharing screen or spotlighting a speaker, attach those too!
      if (isHost && screenStreamRef.current && screenTrackRef.current) {
        try {
          const sender = pc.addTrack(screenTrackRef.current, screenStreamRef.current);
          screenSendersRef.current.set(remotePeerId, sender);
        } catch {
          // ignore
        }
      }
      if (
        isHost &&
        spotlightRelayStreamRef.current &&
        sharedSpeakerPeerIdRef.current &&
        sharedSpeakerPeerIdRef.current !== remotePeerId
      ) {
        const spTrack = spotlightRelayStreamRef.current.getVideoTracks()[0];
        if (spTrack) {
          try {
            const sender = pc.addTrack(spTrack, spotlightRelayStreamRef.current);
            spotlightSendersRef.current.set(remotePeerId, sender);
          } catch {
            // ignore
          }
        }
      }

      setPeers((prev) => ({
        ...prev,
        [remotePeerId]: prev[remotePeerId] ?? {
          peerId: remotePeerId,
          userId: meta.userId,
          name: meta.name,
          college: meta.college,
          isHost: meta.isHost,
          micOn: true,
          camOn: true,
          speaking: false,
          handRaised: false,
          stream: null,
          connectionState: "connecting",
        },
      }));

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          broadcast("ice", {
            toPeerId: remotePeerId,
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        setPeers((prev) => {
          const cur = prev[remotePeerId];
          if (!cur) return prev;
          return { ...prev, [remotePeerId]: { ...cur, connectionState: st } };
        });
        if (st === "failed" || st === "closed") {
          // Don't instantly wipe if briefly reconnecting; host will re-offer on next ready
          if (st === "closed") removePeer(remotePeerId);
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams[0] ?? new MediaStream([ev.track]);

        // Classify incoming HOST streams (Face Cam vs Screen Share vs Optional Speaker Spotlight)
        if (meta.isHost && ev.track.kind === "video") {
          hostStreamsMapRef.current.set(remoteStream.id, remoteStream);
          const m = hostStreamsMetaRef.current;
          if (m.screenStreamId && remoteStream.id === m.screenStreamId) {
            setRemoteHostScreenStream(remoteStream);
          } else if (m.spotlightStreamId && remoteStream.id === m.spotlightStreamId) {
            setRemoteSpotlightStream(remoteStream);
          } else {
            setRemoteHostCamStream(remoteStream);
          }
        }

        setPeers((prev) => {
          const cur = prev[remotePeerId] ?? {
            peerId: remotePeerId,
            userId: meta.userId,
            name: meta.name,
            college: meta.college,
            isHost: meta.isHost,
            micOn: true,
            camOn: true,
            speaking: false,
            handRaised: false,
            stream: null,
            connectionState: "connected",
          };
          const keepHostPrimary =
            meta.isHost &&
            cur.stream &&
            (remoteStream.id === hostStreamsMetaRef.current.screenStreamId ||
              remoteStream.id === hostStreamsMetaRef.current.spotlightStreamId);
          return {
            ...prev,
            [remotePeerId]: {
              ...cur,
              stream: keepHostPrimary ? cur.stream : remoteStream,
              connectionState: "connected",
            },
          };
        });

        // Dual-layer real-time speaking detection directly on teacher's incoming audio stream!
        if (ev.track.kind === "audio") {
          remoteMonitorsRef.current.get(remotePeerId)?.();
          const stopMon = attachSpeakingMonitor(remoteStream, (isSpeaking) => {
            setPeers((prev) => {
              const cur = prev[remotePeerId];
              if (!cur) return prev;
              if (cur.speaking === isSpeaking) return prev;
              return { ...prev, [remotePeerId]: { ...cur, speaking: isSpeaking } };
            });
          });
          remoteMonitorsRef.current.set(remotePeerId, stopMon);
        }
      };

      return pc;
    },
    [broadcast, removePeer]
  );

  // Flush queued ICE candidates once remote description is set
  const flushIce = useCallback(async (remotePeerId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(remotePeerId);
    if (!queued || queued.length === 0) return;
    pendingIceRef.current.delete(remotePeerId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore stale candidate
      }
    }
  }, []);

  // Join the Live Realtime Signaling Channel & Room (INSTANT — never blocks on camera or TURN!)
  const enterRoom = async () => {
    setJoining(true);
    setConnStatus("connecting");
    try {
      const existingStream = localStreamRef.current;
      // Apply lobby toggle states immediately if stream is already ready
      if (existingStream) {
        existingStream.getAudioTracks().forEach((t) => (t.enabled = micOn));
        existingStream.getVideoTracks().forEach((t) => (t.enabled = camOn));
      } else if (!acquireLockRef.current && (camOn || micOn)) {
        // Acquire camera/mic in the background so user enters the room at 0ms!
        acquireMedia(facingMode, camOn, micOn)
          .then((stream) => {
            if (!stream) return;
            stream.getAudioTracks().forEach((t) => (t.enabled = micOnRef.current));
            stream.getVideoTracks().forEach((t) => (t.enabled = camOnRef.current));
            localStreamRef.current = stream;
            setLocalStream(stream);
            stream.getVideoTracks().forEach((vt) => applyLocalTrack(vt, "video"));
            stream.getAudioTracks().forEach((at) => applyLocalTrack(at, "audio"));
            broadcast("state", {
              micOn: micOnRef.current,
              camOn: camOnRef.current,
              speaking: false,
              handRaised: handRef.current,
            });
          })
          .catch(() => null);
      }

      const sb = getSupabaseBrowserClient();
      const channel = sb.channel(`live-class:${liveClass.id}`, {
        config: { broadcast: { self: false, ack: false } },
      });
      channelRef.current = channel;

      // Teacher creates WebRTC offer when any student signals ready
      channel.on("broadcast", { event: "ready" }, async ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const fromId = String(p.fromPeerId ?? "");
        if (!fromId || fromId === peerIdRef.current) return;
        const remoteIsHost = Boolean(p.isHost);

        // Star topology: Teacher connects to EVERY student; Students connect ONLY to Teacher(s)
        if (!isHost && !remoteIsHost) return;
        if (!isHost) {
          // Student only waits for offer from teacher
          setPeers((prev) => ({
            ...prev,
            [fromId]: {
              peerId: fromId,
              userId: String(p.userId ?? ""),
              name: String(p.name ?? "Teacher"),
              college: String(p.college ?? ""),
              isHost: true,
              micOn: Boolean(p.micOn ?? true),
              camOn: Boolean(p.camOn ?? true),
              speaking: Boolean(p.speaking ?? false),
              handRaised: false,
              stream: prev[fromId]?.stream ?? null,
              connectionState: prev[fromId]?.connectionState ?? "connecting",
            },
          }));
          return;
        }

        // Host initiates offer to newly joined student
        if (remoteIsHost) return; // Don't double-mesh between co-hosts unless needed
        try {
          // Recreate PC cleanly if student re-joined/refreshed
          if (pcsRef.current.has(fromId)) {
            removePeer(fromId);
          }
          const pc = ensurePeerConnection(fromId, {
            userId: String(p.userId ?? ""),
            name: String(p.name ?? "Student"),
            college: String(p.college ?? ""),
            isHost: false,
          });
          setPeers((prev) => {
            const cur = prev[fromId];
            if (!cur) return prev;
            return {
              ...prev,
              [fromId]: {
                ...cur,
                micOn: Boolean(p.micOn ?? true),
                camOn: Boolean(p.camOn ?? true),
                handRaised: Boolean(p.handRaised ?? false),
              },
            };
          });
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true,
          });
          await pc.setLocalDescription(offer);
          broadcast("offer", { toPeerId: fromId, sdp: offer });
          // Enforce room default "Mute Students on Join"
          if (muteOnJoinRef.current) {
            broadcast("teacher-mute", { toPeerId: fromId });
          }
          // Send current host stream IDs so late-joining students classify Screen vs Face Cam immediately!
          broadcast("host-streams", {
            camStreamId: localStreamRef.current?.id ?? null,
            screenStreamId: screenStreamRef.current?.id ?? null,
            screenSharing: Boolean(screenStreamRef.current),
            spotlightStreamId:
              sharedSpeakerPeerIdRef.current && sharedSpeakerPeerIdRef.current !== fromId
                ? spotlightRelayStreamRef.current?.id ?? null
                : null,
            spotlightPeerId:
              sharedSpeakerPeerIdRef.current && sharedSpeakerPeerIdRef.current !== fromId
                ? sharedSpeakerPeerIdRef.current
                : null,
            spotlightName:
              sharedSpeakerPeerIdRef.current && sharedSpeakerPeerIdRef.current !== fromId
                ? hostStreamsMetaRef.current.spotlightName
                : null,
          });
        } catch {
          // ignore negotiation glitch
        }
      });

      // Host broadcasts host-ready so already-waiting students announce themselves
      channel.on("broadcast", { event: "host-ready" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const fromId = String(p.fromPeerId ?? "");
        if (!fromId || fromId === peerIdRef.current) return;
        if (!isHost) {
          broadcast("ready", {
            micOn: micOnRef.current,
            camOn: camOnRef.current,
            speaking: speakingRef.current,
            handRaised: handRef.current,
          });
        }
      });

      // Handle incoming WebRTC Offer (Student receives offer from Teacher)
      channel.on("broadcast", { event: "offer" }, async ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (String(p.toPeerId ?? "") !== peerIdRef.current) return;
        const fromId = String(p.fromPeerId ?? "");
        if (!fromId) return;
        try {
          if (!Boolean(p.renegotiate) && pcsRef.current.has(fromId)) removePeer(fromId);
          const pc = ensurePeerConnection(fromId, {
            userId: String(p.userId ?? ""),
            name: String(p.name ?? "Teacher"),
            college: String(p.college ?? ""),
            isHost: Boolean(p.isHost ?? true),
          });
          await pc.setRemoteDescription(
            new RTCSessionDescription(p.sdp as RTCSessionDescriptionInit)
          );
          await flushIce(fromId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          broadcast("answer", { toPeerId: fromId, sdp: answer });
        } catch {
          // ignore negotiation error
        }
      });

      // Handle incoming WebRTC Answer (Teacher receives answer from Student)
      channel.on("broadcast", { event: "answer" }, async ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (String(p.toPeerId ?? "") !== peerIdRef.current) return;
        const fromId = String(p.fromPeerId ?? "");
        const pc = pcsRef.current.get(fromId);
        if (!pc) return;
        try {
          if (pc.signalingState !== "stable") {
            await pc.setRemoteDescription(
              new RTCSessionDescription(p.sdp as RTCSessionDescriptionInit)
            );
            await flushIce(fromId, pc);
          }
        } catch {
          // ignore
        }
      });

      // Handle incoming ICE candidate
      channel.on("broadcast", { event: "ice" }, async ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (String(p.toPeerId ?? "") !== peerIdRef.current) return;
        const fromId = String(p.fromPeerId ?? "");
        const cand = p.candidate as RTCIceCandidateInit | undefined;
        if (!fromId || !cand) return;
        const pc = pcsRef.current.get(fromId);
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // ignore
          }
        } else {
          const list = pendingIceRef.current.get(fromId) ?? [];
          list.push(cand);
          pendingIceRef.current.set(fromId, list);
        }
      });

      // Host broadcasts stream classification (cam vs screen vs optional spotlight student cam)
      channel.on("broadcast", { event: "host-streams" }, ({ payload }) => {
        if (isHost) return;
        const p = payload as Record<string, unknown>;
        const nextMeta: HostStreamsMeta = {
          camStreamId: p.camStreamId ? String(p.camStreamId) : null,
          screenStreamId: p.screenStreamId ? String(p.screenStreamId) : null,
          screenSharing: Boolean(p.screenSharing),
          spotlightStreamId: p.spotlightStreamId ? String(p.spotlightStreamId) : null,
          spotlightPeerId: p.spotlightPeerId ? String(p.spotlightPeerId) : null,
          spotlightName: p.spotlightName ? String(p.spotlightName) : null,
        };
        setHostStreamsMeta(nextMeta);
        // Reclassify any streams that already arrived via ontrack before signaling
        if (nextMeta.camStreamId && hostStreamsMapRef.current.has(nextMeta.camStreamId)) {
          setRemoteHostCamStream(hostStreamsMapRef.current.get(nextMeta.camStreamId) ?? null);
        }
        if (nextMeta.screenSharing && nextMeta.screenStreamId) {
          setRemoteHostScreenStream(hostStreamsMapRef.current.get(nextMeta.screenStreamId) ?? null);
        } else {
          setRemoteHostScreenStream(null);
        }
        if (nextMeta.spotlightStreamId && nextMeta.spotlightPeerId !== peerIdRef.current) {
          setRemoteSpotlightStream(hostStreamsMapRef.current.get(nextMeta.spotlightStreamId) ?? null);
        } else {
          setRemoteSpotlightStream(null);
        }
      });

      // Teacher syncs privacy-safe student NAME roster (NO other students' cameras!)
      channel.on("broadcast", { event: "roster-sync" }, ({ payload }) => {
        if (isHost) return;
        const p = payload as Record<string, unknown>;
        if (Array.isArray(p.roster)) {
          setClassRoster(p.roster as RosterStudent[]);
        }
      });

      // Handle speaking / mic / cam / handRaised live state
      channel.on("broadcast", { event: "state" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const fromId = String(p.fromPeerId ?? "");
        if (!fromId || fromId === peerIdRef.current) return;
        if (p.handRaised !== undefined) {
          const raised = Boolean(p.handRaised);
          const studentName = String(p.name ?? "Student");
          setHandQueue((prev) => {
            if (raised) {
              if (prev.some((h) => h.peerId === fromId)) return prev;
              return [...prev, { peerId: fromId, name: studentName, ts: Date.now() }];
            }
            return prev.filter((h) => h.peerId !== fromId);
          });
        }
        setPeers((prev) => {
          const cur = prev[fromId];
          if (!cur) return prev;
          return {
            ...prev,
            [fromId]: {
              ...cur,
              micOn: p.micOn !== undefined ? Boolean(p.micOn) : cur.micOn,
              camOn: p.camOn !== undefined ? Boolean(p.camOn) : cur.camOn,
              speaking: p.speaking !== undefined ? Boolean(p.speaking) : cur.speaking,
              handRaised: p.handRaised !== undefined ? Boolean(p.handRaised) : cur.handRaised,
            },
          };
        });
      });

      // Floating Emoji Reactions (👍 👏 ❓ 🔥)
      channel.on("broadcast", { event: "reaction" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const emoji = String(p.emoji ?? "");
        if (!REACTION_EMOJIS.includes(emoji as (typeof REACTION_EMOJIS)[number])) return;
        spawnReaction(emoji, String(p.name ?? "Student"));
      });

      // Room settings sync (Mute on Join)
      channel.on("broadcast", { event: "room-settings" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (p.muteOnJoin !== undefined) {
          setMuteOnJoin(Boolean(p.muteOnJoin));
        }
      });

      // Teacher force-mute command for student(s)
      channel.on("broadcast", { event: "teacher-mute" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const target = String(p.toPeerId ?? "ALL");
        if (isHost) return;
        if (target === "ALL" || target === peerIdRef.current) {
          const ls = localStreamRef.current;
          if (ls) ls.getAudioTracks().forEach((t) => (t.enabled = false));
          setMicOn(false);
          setLocalSpeaking(false);
          broadcast("state", {
            micOn: false,
            camOn: camOnRef.current,
            speaking: false,
            handRaised: handRef.current,
          });
        }
      });

      // Class status updates (LIVE / ENDED)
      channel.on("broadcast", { event: "class-status" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const st = String(p.status ?? "") as LiveClassStatus;
        if (st === "SCHEDULED" || st === "LIVE" || st === "ENDED") {
          setLiveClass((prev) => ({ ...prev, status: st }));
        }
      });

      // Live pinned classroom announcement broadcast from Teacher / Admin
      channel.on("broadcast", { event: "announcement" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const txt = String(p.text ?? "").trim();
        setAnnouncementBanner(txt || null);
      });

      // Classroom Chat
      channel.on("broadcast", { event: "chat" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const msg: ChatMessage = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderName: String(p.name ?? "Participant"),
          isHost: Boolean(p.isHost),
          text: String(p.text ?? "").slice(0, 400),
          ts: new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
        };
        if (!msg.text.trim()) return;
        setMessages((prev) => [...prev.slice(-99), msg]);
        if (!chatOpenRef.current) setUnreadChat((c) => c + 1);
      });

      // TURN credentials are pre-fetched on lobby mount (never block joining!)
      if (!iceLoadedRef.current) {
        iceLoadedRef.current = true;
        fetch("/api/live-classes/ice-servers", { cache: "no-store" })
          .then(async (iceRes) => {
            if (!iceRes.ok) return;
            const iceJson = await iceRes.json().catch(() => ({}));
            if (Array.isArray(iceJson.iceServers) && iceJson.iceServers.length > 0) {
              iceServersRef.current = iceJson.iceServers as RTCIceServer[];
              setTurnActive(Boolean(iceJson.turnConfigured));
            }
          })
          .catch(() => null);
      }

      // Peer leave notification
      channel.on("broadcast", { event: "leave" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const fromId = String(p.fromPeerId ?? "");
        if (fromId) removePeer(fromId);
      });

      // Teacher force-camera-off command
      channel.on("broadcast", { event: "teacher-cam-off" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (isHost) return;
        if (String(p.toPeerId ?? "") === peerIdRef.current) {
          localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = false));
          setCamOn(false);
          broadcast("state", {
            micOn: micOnRef.current,
            camOn: false,
            speaking: speakingRef.current,
            handRaised: handRef.current,
          });
        }
      });

      // Teacher kick/remove student command
      channel.on("broadcast", { event: "teacher-kick" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (isHost) return;
        if (String(p.toPeerId ?? "") === peerIdRef.current) {
          localStreamRef.current?.getTracks().forEach((t) => t.stop());
          pcsRef.current.forEach((pc) => pc.close());
          pcsRef.current.clear();
          setKickedNotice("The teacher removed you from this live session.");
          setPhase("lobby");
        }
      });

      // Room lock toggle
      channel.on("broadcast", { event: "room-lock" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        setRoomLocked(Boolean(p.locked));
      });

      // Collaborative Whiteboard real-time sync
      channel.on("broadcast", { event: "whiteboard-toggle" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        setWhiteboardOpen(Boolean(p.open));
      });
      channel.on("broadcast", { event: "whiteboard-draw" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (p.stroke) wbStrokeHandlerRef.current?.(p.stroke as WhiteboardStroke);
      });
      channel.on("broadcast", { event: "whiteboard-clear" }, () => {
        wbClearHandlerRef.current?.();
      });

      // In-Class Live Poll real-time sync
      channel.on("broadcast", { event: "poll-start" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        if (p.poll) {
          setActivePoll(p.poll as LivePollState);
          setPollOpen(true);
        }
      });
      channel.on("broadcast", { event: "poll-vote" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const pollId = String(p.pollId ?? "");
        const voterId = String(p.fromPeerId ?? "");
        const opt = String(p.option ?? "") as "A" | "B" | "C" | "D";
        if (!pollId || !voterId || !["A", "B", "C", "D"].includes(opt)) return;
        setActivePoll((prev) =>
          prev && prev.id === pollId
            ? { ...prev, votes: { ...prev.votes, [voterId]: opt } }
            : prev
        );
      });
      channel.on("broadcast", { event: "poll-end" }, () => {
        setActivePoll((prev) => (prev ? { ...prev, active: false } : prev));
      });

      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnStatus("connected");
          setReconnecting(false);
          hadConnectedOnceRef.current = true;
          if (isHost) {
            broadcast("host-ready", {});
          } else {
            broadcast("ready", {
              micOn: micOnRef.current,
              camOn: camOnRef.current,
              speaking: false,
              handRaised: handRef.current,
            });
          }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnStatus("error");
          if (hadConnectedOnceRef.current) setReconnecting(true);
        }
      });

      // Load persistent session chat history (gracefully returns [] if table not migrated)
      fetch(`/api/live-classes/${liveClass.id}/chat`, { cache: "no-store" })
        .then(async (r) => {
          if (!r.ok) return;
          const j = await r.json().catch(() => ({}));
          if (Array.isArray(j.messages) && j.messages.length > 0) {
            setMessages(j.messages as ChatMessage[]);
          }
        })
        .catch(() => null);

      setPhase("room");

      // Record attendance join
      fetch(`/api/live-classes/${liveClass.id}/attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join" }),
      }).catch(() => null);
    } catch {
      setConnStatus("error");
      setMediaError("Failed to connect to live classroom. Please check your internet and retry.");
    } finally {
      setJoining(false);
    }
  };

  // Recording duration timer
  useEffect(() => {
    if (!recording) {
      setRecSeconds(0);
      return;
    }
    const id = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  // 1-Click Local Class Recording (zero server storage cost — downloads .webm straight to host laptop!)
  const toggleRecording = async () => {
    if (!isHost) return;
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      const tracks = [...displayStream.getVideoTracks()];
      const localMic = localStreamRef.current?.getAudioTracks()[0];
      if (localMic) tracks.push(localMic.clone());
      else tracks.push(...displayStream.getAudioTracks());

      const mixed = new MediaStream(tracks);
      recStreamRef.current = displayStream;
      recChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : "video/webm";
      const rec = new MediaRecorder(mixed, { mimeType });
      recorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(recChunksRef.current, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${liveClass.roomCode || "class"}-${Date.now()}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        recStreamRef.current?.getTracks().forEach((t) => t.stop());
        recStreamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
      };
      displayStream.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (rec.state !== "inactive") rec.stop();
      });
      rec.start(1000);
      setRecording(true);
    } catch {
      // User cancelled screen capture picker
    }
  };

  // Attendance heartbeat every 30s while in room
  useEffect(() => {
    if (phase !== "room") return;
    const id = window.setInterval(() => {
      fetch(`/api/live-classes/${liveClass.id}/attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "heartbeat" }),
      }).catch(() => null);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [phase, liveClass.id]);

  // Network quality monitor (WebRTC getStats RTT every 5s -> green/yellow/red dot)
  useEffect(() => {
    if (phase !== "room") return;
    const id = window.setInterval(() => {
      pcsRef.current.forEach(async (pc, remoteId) => {
        try {
          const stats = await pc.getStats();
          let rttMs: number | null = null;
          stats.forEach((report) => {
            if (
              report.type === "candidate-pair" &&
              (report as RTCStats & { state?: string; currentRoundTripTime?: number }).state === "succeeded"
            ) {
              const rtt = (report as RTCStats & { currentRoundTripTime?: number }).currentRoundTripTime;
              if (typeof rtt === "number") rttMs = rtt * 1000;
            }
          });
          if (rttMs !== null) {
            const q: "good" | "fair" | "poor" = rttMs < 150 ? "good" : rttMs < 350 ? "fair" : "poor";
            setPeers((prev) => {
              const cur = prev[remoteId];
              if (!cur || cur.networkQuality === q) return prev;
              return { ...prev, [remoteId]: { ...cur, networkQuality: q } };
            });
          }
        } catch {
          // ignore stats glitch
        }
      });
    }, 5_000);
    return () => window.clearInterval(id);
  }, [phase]);

  // Clean shutdown on unmount / tab close
  useEffect(() => {
    const cleanup = () => {
      try {
        if (channelRef.current) {
          channelRef.current.send({
            type: "broadcast",
            event: "leave",
            payload: { fromPeerId: peerIdRef.current },
          });
          getSupabaseBrowserClient().removeChannel(channelRef.current);
          channelRef.current = null;
        }
      } catch {
        // ignore
      }
      pcsRef.current.forEach((pc) => pc.close());
      pcsRef.current.clear();
      remoteMonitorsRef.current.forEach((fn) => fn());
      remoteMonitorsRef.current.clear();
      localMonitorCleanupRef.current?.();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenTrackRef.current?.stop();
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      recStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
    window.addEventListener("beforeunload", cleanup);
    return () => {
      window.removeEventListener("beforeunload", cleanup);
      cleanup();
    };
  }, []);

  // Controls
  const toggleMic = async () => {
    const next = !micOn;
    const liveAudio = localStreamRef.current?.getAudioTracks().filter((t) => t.readyState === "live") ?? [];
    if (next && liveAudio.length === 0) {
      const fresh = await acquireMedia(facingMode, false, true);
      const at = fresh?.getAudioTracks()[0];
      if (!at) return;
      applyLocalTrack(at, "audio");
      setMicOn(true);
      broadcast("state", {
        micOn: true,
        camOn: camOnRef.current,
        speaking: false,
        handRaised: handRef.current,
      });
      return;
    }
    setMicOn(next);
    if (!next) setLocalSpeaking(false);
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = next));
    broadcast("state", {
      micOn: next,
      camOn: camOnRef.current,
      speaking: next ? speakingRef.current : false,
      handRaised: handRef.current,
    });
  };

  const toggleCam = async () => {
    const next = !camOn;
    const liveVideo = localStreamRef.current?.getVideoTracks().filter((t) => t.readyState === "live") ?? [];
    if (next && liveVideo.length === 0) {
      const fresh = await acquireMedia(facingMode, true, false, {
        videoDeviceId: selectedVideoIdRef.current || undefined,
      });
      const vt = fresh?.getVideoTracks()[0];
      if (!vt) return;
      applyLocalTrack(vt, "video");
      setCamOn(true);
      broadcast("state", {
        micOn: micOnRef.current,
        camOn: true,
        speaking: speakingRef.current,
        handRaised: handRef.current,
      });
      return;
    }
    setCamOn(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = next));
    broadcast("state", {
      micOn: micOnRef.current,
      camOn: next,
      speaking: speakingRef.current,
      handRaised: handRef.current,
    });
  };

  const flipCamera = async () => {
    const nextMode = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextMode);
    setSelectedVideoId("");
    const fresh = await acquireMedia(nextMode, true, false, {
      videoDeviceId: "",
      releaseExisting: true,
    });
    if (!fresh) return;
    const newVideoTrack = fresh.getVideoTracks()[0];
    if (!newVideoTrack) return;
    applyLocalTrack(newVideoTrack, "video");
    setCamOn(true);
  };

  // Helper: Renegotiate WebRTC offer for a specific peer or all connected students
  const renegotiatePeers = useCallback(
    async (targetPeerIds?: string[]) => {
      const ids = targetPeerIds ?? Array.from(pcsRef.current.keys());
      await Promise.all(
        ids.map(async (pid) => {
          const pc = pcsRef.current.get(pid);
          if (!pc || pc.connectionState === "closed") return;
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            broadcast("offer", { toPeerId: pid, sdp: offer, renegotiate: true });
          } catch {
            // ignore transient state error
          }
        })
      );
    },
    [broadcast]
  );

  const emitHostStreams = useCallback(
    (overrides?: Partial<HostStreamsMeta>) => {
      const meta: HostStreamsMeta = {
        camStreamId: localStreamRef.current?.id ?? null,
        screenStreamId: screenStreamRef.current?.id ?? null,
        screenSharing: Boolean(screenStreamRef.current),
        spotlightStreamId: spotlightRelayStreamRef.current?.id ?? null,
        spotlightPeerId: sharedSpeakerPeerIdRef.current,
        spotlightName: hostStreamsMetaRef.current.spotlightName,
        ...overrides,
      };
      hostStreamsMetaRef.current = meta;
      setHostStreamsMeta(meta);
      broadcast("host-streams", meta as unknown as Record<string, unknown>);
    },
    [broadcast]
  );

  // Stop sharing any student camera back to the class (restores full privacy immediately!)
  const stopSharedSpeaker = useCallback(async () => {
    spotlightSendersRef.current.forEach((sender, pid) => {
      const pc = pcsRef.current.get(pid);
      if (pc) {
        try {
          pc.removeTrack(sender);
        } catch {
          // ignore
        }
      }
    });
    spotlightSendersRef.current.clear();
    spotlightRelayStreamRef.current = null;
    sharedSpeakerPeerIdRef.current = null;
    setSharedSpeakerPeerId(null);
    emitHostStreams({ spotlightStreamId: null, spotlightPeerId: null, spotlightName: null });
    await renegotiatePeers();
  }, [emitHostStreams, renegotiatePeers]);

  // Teacher optional relay: broadcast ONE selected/speaking student's cam to all other students
  const shareSpeakerToClass = useCallback(
    async (student: PeerState | null) => {
      if (!isHost) return;
      if (!student || !student.stream || !student.camOn) {
        await stopSharedSpeaker();
        return;
      }
      const videoTrack = student.stream.getVideoTracks()[0];
      if (!videoTrack) {
        await stopSharedSpeaker();
        return;
      }

      // Clean out previous relay senders first
      spotlightSendersRef.current.forEach((sender, pid) => {
        const pc = pcsRef.current.get(pid);
        if (pc) {
          try {
            pc.removeTrack(sender);
          } catch {
            // ignore
          }
        }
      });
      spotlightSendersRef.current.clear();

      const relayStream = new MediaStream([videoTrack]);
      spotlightRelayStreamRef.current = relayStream;
      sharedSpeakerPeerIdRef.current = student.peerId;
      setSharedSpeakerPeerId(student.peerId);

      const targetIds: string[] = [];
      pcsRef.current.forEach((pc, pid) => {
        if (pid === student.peerId || pc.connectionState === "closed") return;
        try {
          const sender = pc.addTrack(videoTrack, relayStream);
          spotlightSendersRef.current.set(pid, sender);
          targetIds.push(pid);
        } catch {
          // ignore
        }
      });

      emitHostStreams({
        spotlightStreamId: relayStream.id,
        spotlightPeerId: student.peerId,
        spotlightName: student.name,
      });
      await renegotiatePeers(targetIds);
    },
    [emitHostStreams, isHost, renegotiatePeers, stopSharedSpeaker]
  );

  // Dual-Stream Screen Share: keeps Teacher's LIVE FACE CAM running in the student's bottom corner!
  const toggleScreenShare = async () => {
    if (!isHost) return;
    if (screenSharing) {
      screenSendersRef.current.forEach((sender, pid) => {
        const pc = pcsRef.current.get(pid);
        if (pc) {
          try {
            pc.removeTrack(sender);
          } catch {
            // ignore
          }
        }
      });
      screenSendersRef.current.clear();
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      screenTrackRef.current = null;
      setScreenSharing(false);
      emitHostStreams({ screenStreamId: null, screenSharing: false });
      await renegotiatePeers();
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 24 } },
        audio: false,
      });
      const displayTrack = displayStream.getVideoTracks()[0];
      if (!displayTrack) return;
      screenStreamRef.current = displayStream;
      screenTrackRef.current = displayTrack;
      setScreenSharing(true);

      pcsRef.current.forEach((pc, pid) => {
        if (pc.connectionState === "closed") return;
        try {
          const sender = pc.addTrack(displayTrack, displayStream);
          screenSendersRef.current.set(pid, sender);
        } catch {
          // ignore
        }
      });

      emitHostStreams({ screenStreamId: displayStream.id, screenSharing: true });
      await renegotiatePeers();

      displayTrack.onended = () => {
        screenSendersRef.current.forEach((sender, pid) => {
          const pc = pcsRef.current.get(pid);
          if (pc) {
            try {
              pc.removeTrack(sender);
            } catch {
              // ignore
            }
          }
        });
        screenSendersRef.current.clear();
        screenStreamRef.current = null;
        screenTrackRef.current = null;
        setScreenSharing(false);
        emitHostStreams({ screenStreamId: null, screenSharing: false });
        renegotiatePeers();
      };
    } catch {
      // User cancelled picker
    }
  };

  const toggleHand = () => {
    const next = !handRaised;
    setHandRaised(next);
    broadcast("state", {
      micOn: micOnRef.current,
      camOn: camOnRef.current,
      speaking: speakingRef.current,
      handRaised: next,
    });
  };

  const muteStudent = (targetPeerId: string | "ALL") => {
    if (!isHost) return;
    broadcast("teacher-mute", { toPeerId: targetPeerId });
  };

  const updateClassStatus = async (status: LiveClassStatus) => {
    const prevStatus = liveClass.status;
    setUpdatingStatus(true);
    setEndClassError(null);

    // Instant optimistic transition — notifies every connected student immediately!
    setLiveClass((prev) => ({ ...prev, status }));
    broadcast("class-status", { status });
    if (status === "ENDED") {
      setEndClassModalOpen(false);
    }

    try {
      const res = await fetch(`/api/live-classes/${liveClass.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Roll back if server rejected (e.g. outside 30-min window)
        setLiveClass((prev) => ({ ...prev, status: prevStatus }));
        broadcast("class-status", { status: prevStatus });
        const msg = json.error ?? "Failed to update live class status. Please try again.";
        setEndClassError(msg);
        if (status === "ENDED") setEndClassModalOpen(true);
        else setMediaError(msg);
        return false;
      }
      if (json.liveClass) {
        setLiveClass((prev) => ({ ...prev, status: json.liveClass.status }));
      }
      if (status === "ENDED" && isHost) {
        setSummaryOpen(true);
        setSummaryLoading(true);
        setSummaryError(null);
        fetch(`/api/live-classes/${liveClass.id}/summary`, { cache: "no-store" })
          .then(async (r) => {
            const j = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(j.error ?? "Failed to load attendance summary.");
            setSummaryData(j.summary as SessionSummaryData);
          })
          .catch((e) => setSummaryError(e instanceof Error ? e.message : "Summary unavailable."))
          .finally(() => setSummaryLoading(false));
      }
      return true;
    } catch {
      setLiveClass((prev) => ({ ...prev, status: prevStatus }));
      broadcast("class-status", { status: prevStatus });
      const msg = "Network error while updating class status. Please try again.";
      setEndClassError(msg);
      if (status === "ENDED") setEndClassModalOpen(true);
      else setMediaError(msg);
      return false;
    } finally {
      setUpdatingStatus(false);
    }
  };

  const sendChatText = useCallback(
    (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;
      setMessages((prev) => [
        ...prev.slice(-149),
        {
          id: `${Date.now()}-me`,
          senderName: `${viewer.name} (You)`,
          isHost,
          text,
          ts: new Date().toLocaleTimeString("en-IN", {
            hour: "numeric",
            minute: "2-digit",
            timeZone: "Asia/Kolkata",
          }),
        },
      ]);
      broadcast("chat", { text });
      // Persist to DB asynchronously (non-blocking)
      fetch(`/api/live-classes/${liveClass.id}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }).catch(() => null);
    },
    [broadcast, isHost, liveClass.id, viewer.name]
  );

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    setChatInput("");
    sendChatText(text);
  };

  const sendReaction = (emoji: (typeof REACTION_EMOJIS)[number]) => {
    spawnReaction(emoji, viewer.name);
    broadcast("reaction", { emoji });
  };

  const callNextHand = () => {
    if (!isHost || handQueue.length === 0) return;
    const next = handQueue[0]!;
    setHandQueue((prev) => prev.slice(1));
    setSpotlightPeerId(next.peerId);
    setPeers((prev) => {
      const cur = prev[next.peerId];
      if (!cur) return prev;
      return { ...prev, [next.peerId]: { ...cur, handRaised: false } };
    });
    sendChatText(`Calling on ${next.name} — please go ahead and speak!`);
  };

  // Teacher keyboard shortcuts (M mic, V cam, S share screen, W board, P poll, R record)
  useEffect(() => {
    if (!isHost || phase !== "room") return;
    const onShortcut = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "m") toggleMic();
      else if (key === "v") toggleCam();
      else if (key === "s") toggleScreenShare();
      else if (key === "w") {
        setWhiteboardOpen((cur) => {
          const next = !cur;
          broadcast("whiteboard-toggle", { open: next });
          return next;
        });
      } else if (key === "p") setPollOpen((cur) => !cur);
      else if (key === "r") toggleRecording();
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  });

  const copyJoinLink = () => {
    const url = `${window.location.origin}/live/${liveClass.id}`;
    navigator.clipboard?.writeText(url).catch(() => null);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const finalizeLeave = async () => {
    broadcast("leave", {});
    await fetch(`/api/live-classes/${liveClass.id}/attendance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "leave" }),
    }).catch(() => null);
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenTrackRef.current?.stop();
    pcsRef.current.forEach((pc) => pc.close());
    router.push(backHref);
  };

  const leaveRoom = async () => {
    if (!isHost) {
      setFeedbackOpen(true);
      return;
    }
    await finalizeLeave();
  };

  // Partition remote peers
  const studentPeers = useMemo(
    () =>
      Object.values(peers)
        .filter((p) => !p.isHost)
        .sort((a, b) => {
          // Speaking & raised-hand students float subtly to the top for teacher visibility!
          if (a.speaking !== b.speaking) return a.speaking ? -1 : 1;
          if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
          return a.name.localeCompare(b.name);
        }),
    [peers]
  );

  const hostPeer = useMemo(
    () => Object.values(peers).find((p) => p.isHost) ?? null,
    [peers]
  );

  const spotlightPeer = spotlightPeerId ? peers[spotlightPeerId] ?? null : null;

  // Teacher broadcasts privacy-safe student NAME roster (NO faces) to all students in real time
  useEffect(() => {
    if (!isHost || phase !== "room") return;
    const t = window.setTimeout(() => {
      const roster: RosterStudent[] = studentPeers.map((sp) => ({
        peerId: sp.peerId,
        name: sp.name,
        college: sp.college,
        micOn: sp.micOn,
        speaking: sp.speaking,
        handRaised: sp.handRaised,
      }));
      broadcast("roster-sync", { roster });
    }, 180);
    return () => window.clearTimeout(t);
  }, [isHost, phase, studentPeers, broadcast]);

  // Optional: when Teacher enables Auto-Share Speaker Cam, automatically show whoever is speaking
  useEffect(() => {
    if (!isHost || !autoShareSpeaker || phase !== "room") return;
    const activeSpeaker = studentPeers.find((sp) => sp.speaking && sp.camOn && sp.stream);
    if (activeSpeaker && activeSpeaker.peerId !== sharedSpeakerPeerIdRef.current) {
      shareSpeakerToClass(activeSpeaker);
    }
  }, [isHost, autoShareSpeaker, phase, studentPeers, shareSpeakerToClass]);

  // Responsive adaptive grid for Teacher seeing ALL online students on one screen
  const teacherGridCols = useMemo(() => {
    const count = studentPeers.length;
    if (compactGrid) {
      if (count <= 4) return "grid-cols-2 lg:grid-cols-4";
      if (count <= 9) return "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5";
      return "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";
    }
    if (count <= 1) return "grid-cols-1 max-w-2xl mx-auto";
    if (count === 2) return "grid-cols-1 sm:grid-cols-2";
    if (count <= 4) return "grid-cols-2";
    if (count <= 6) return "grid-cols-2 lg:grid-cols-3";
    if (count <= 12) return "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4";
    return "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";
  }, [studentPeers.length, compactGrid]);

  // =================== PRE-JOIN LOBBY ===================
  if (phase === "lobby") {
    return (
      <div className="min-h-screen bg-[#060B18] text-white flex flex-col">
        <header className="border-b border-white/10 px-4 py-4 sm:px-6">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
            <Link
              href={backHref}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>
            <div className="text-right min-w-0">
              <p className="truncate text-sm font-extrabold">{liveClass.title}</p>
              <p className="truncate text-[11px] text-amber-300">
                {liveClass.subject} • Faculty: {liveClass.teacherName}
              </p>
            </div>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-8 px-4 py-10 lg:flex-row">
          {/* Camera preview card */}
          <div className="w-full max-w-xl">
            <div className="relative aspect-video overflow-hidden rounded-3xl border border-white/15 bg-slate-900 shadow-2xl">
              {localStream && camOn ? (
                <StreamVideo
                  stream={localStream}
                  muted
                  mirrored={facingMode === "user"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-400">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/10 text-2xl font-extrabold text-white">
                    {getInitials(viewer.name) || "U"}
                  </div>
                  <p className="text-xs font-semibold">Camera is off</p>
                </div>
              )}

              <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-white/15 bg-[#060B18]/80 px-3 py-2 backdrop-blur-md">
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                    micOn ? "bg-white/15 hover:bg-white/25 text-white" : "bg-rose-600 text-white"
                  }`}
                  aria-label="Toggle microphone"
                >
                  {micOn ? <Mic className="h-4.5 w-4.5" /> : <MicOff className="h-4.5 w-4.5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                    camOn ? "bg-white/15 hover:bg-white/25 text-white" : "bg-rose-600 text-white"
                  }`}
                  aria-label="Toggle camera"
                >
                  {camOn ? <Video className="h-4.5 w-4.5" /> : <VideoOff className="h-4.5 w-4.5" />}
                </button>
                <button
                  type="button"
                  onClick={flipCamera}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 sm:hidden"
                  aria-label="Flip camera"
                >
                  <SwitchCamera className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            {mediaError && (
              <div className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-xs font-semibold text-amber-100">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="leading-relaxed">{mediaError}</p>
                    <button
                      type="button"
                      disabled={mediaLoading}
                      onClick={retryMedia}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-extrabold text-[#0B1221] transition hover:bg-amber-300 disabled:opacity-60"
                    >
                      {mediaLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      Retry Camera &amp; Mic
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Device Selector Bar (Switch Laptop Webcam / USB Cam / Headset) */}
            {(videoDevices.length > 0 || audioDevices.length > 0) && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {videoDevices.length > 0 && (
                  <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-slate-300">
                    <Camera className="h-3.5 w-3.5 shrink-0 text-[#2B4EFF]" />
                    <select
                      value={selectedVideoId}
                      disabled={mediaLoading}
                      onChange={(e) => switchVideoDevice(e.target.value)}
                      className="min-w-0 flex-1 bg-transparent font-semibold text-white outline-none"
                    >
                      <option value="" className="bg-[#0B1221]">
                        Default Camera
                      </option>
                      {videoDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId} className="bg-[#0B1221]">
                          {d.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {audioDevices.length > 0 && (
                  <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-slate-300">
                    <Mic className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <select
                      value={selectedAudioId}
                      disabled={mediaLoading}
                      onChange={(e) => switchAudioDevice(e.target.value)}
                      className="min-w-0 flex-1 bg-transparent font-semibold text-white outline-none"
                    >
                      <option value="" className="bg-[#0B1221]">
                        Default Microphone
                      </option>
                      {audioDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId} className="bg-[#0B1221]">
                          {d.label || `Microphone ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
          </div>

          {/* Join details card */}
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-white/5 p-6 backdrop-blur-md">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                liveClass.status === "LIVE"
                  ? "bg-red-500/20 text-red-300 border border-red-500/40"
                  : liveClass.status === "ENDED"
                    ? "bg-slate-700 text-slate-300"
                    : "bg-indigo-500/20 text-indigo-200 border border-indigo-400/40"
              }`}
            >
              <Radio className={`h-3.5 w-3.5 ${liveClass.status === "LIVE" ? "animate-pulse" : ""}`} />
              {liveClass.status === "LIVE"
                ? "CLASS IS LIVE NOW"
                : liveClass.status === "ENDED"
                  ? "CLASS ENDED"
                  : "READY TO START"}
            </span>

            <h1 className="mt-3 text-xl font-extrabold">{liveClass.title}</h1>
            <p className="mt-1 text-xs text-slate-300">
              Joining as <strong>{viewer.name}</strong> (
              {isHost ? "Teacher / Host View" : "Student Camera View"})
            </p>

            <ul className="mt-4 space-y-2 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-emerald-400 shrink-0" />
                {isHost
                  ? "See all online students' live cams on one screen."
                  : "Your camera shares live with the teacher (mobile & laptop ready)."}
              </li>
              <li className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-red-400 shrink-0" />
                Speaking students automatically highlight with a <strong>RED border</strong>.
              </li>
              {isHost && (
                <li className="flex items-center gap-2">
                  <Maximize2 className="h-4 w-4 text-amber-400 shrink-0" />
                  Click any student cam tile to open them on the large screen.
                </li>
              )}
            </ul>

            {kickedNotice && (
              <div className="mb-3 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
                {kickedNotice}
              </div>
            )}

            {roomLocked && !isHost && (
              <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200">
                <Lock className="h-4 w-4 shrink-0" />
                This classroom is currently locked by the teacher.
              </div>
            )}

            <button
              type="button"
              disabled={joining || (roomLocked && !isHost)}
              onClick={enterRoom}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B4EFF] px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-[#2B4EFF]/30 transition hover:bg-[#1E38CC] disabled:opacity-60"
            >
              {joining ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Joining Room...
                </>
              ) : isHost ? (
                <>
                  <ShieldCheck className="h-4 w-4" /> Enter Teacher Live View
                </>
              ) : (
                <>
                  <Video className="h-4 w-4" /> Join Live Class Now
                </>
              )}
            </button>
          </div>
        </main>
      </div>
    );
  }

  // =================== ACTIVE LIVE CLASSROOM ===================
  return (
    <div className="flex h-[100dvh] flex-col bg-[#060B18] text-white overflow-hidden">
      {/* Top Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B1221] px-3 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
              liveClass.status === "LIVE"
                ? "bg-red-600 text-white"
                : liveClass.status === "ENDED"
                  ? "bg-slate-700 text-slate-200"
                  : "bg-indigo-600 text-white"
            }`}
          >
            <Radio className={`h-3 w-3 ${liveClass.status === "LIVE" ? "animate-pulse" : ""}`} />
            {liveClass.status}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-xs font-extrabold sm:text-sm">{liveClass.title}</h1>
            <p className="truncate text-[10px] text-slate-400">
              {liveClass.courseCode ? `${liveClass.courseCode} • ` : ""}
              {liveClass.subject} • Room: {liveClass.roomCode}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-200 tabular-nums">
            <Users className="h-3.5 w-3.5 text-emerald-400" />
            {isHost ? `${studentPeers.length} online` : hostPeer ? "Live" : "Waiting"}
          </span>

          {reconnecting && (
            <span className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[10px] font-extrabold text-amber-200">
              <Loader2 className="h-3 w-3 animate-spin" /> Reconnecting...
            </span>
          )}

          {connStatus === "connecting" && !reconnecting && (
            <span className="hidden items-center gap-1 text-[11px] font-semibold text-amber-300 sm:inline-flex">
              <Loader2 className="h-3 w-3 animate-spin" /> Syncing
            </span>
          )}

          {isHost && (
            <>
              {liveClass.status !== "LIVE" ? (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => updateClassStatus("LIVE")}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Radio className="h-3 w-3" /> Go Live
                </button>
              ) : (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => {
                    setEndClassError(null);
                    setEndClassModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-sm shadow-red-600/30 transition hover:bg-red-700 disabled:opacity-60"
                >
                  <Square className="h-3 w-3 fill-current" /> Stop / End Class
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const next = !whiteboardOpen;
                  setWhiteboardOpen(next);
                  broadcast("whiteboard-toggle", { open: next });
                }}
                className={`hidden items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition md:inline-flex ${
                  whiteboardOpen
                    ? "border-amber-400 bg-amber-400 text-[#0B1221]"
                    : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
                }`}
                title="Toggle collaborative live whiteboard"
              >
                <PenTool className="h-3.5 w-3.5" /> Board
              </button>

              <button
                type="button"
                onClick={async () => {
                  const next = !roomLocked;
                  setRoomLocked(next);
                  broadcast("room-lock", { locked: next });
                  await fetch(`/api/live-classes/${liveClass.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ isLocked: next }),
                  }).catch(() => null);
                }}
                className={`hidden items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition lg:inline-flex ${
                  roomLocked
                    ? "border-rose-400/50 bg-rose-500/20 text-rose-200"
                    : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
                }`}
                title={roomLocked ? "Unlock room for students" : "Lock room against latecomers"}
              >
                {roomLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {roomLocked ? "Locked" : "Lock"}
              </button>

              {turnActive && (
                <span
                  className="hidden items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-2 py-1 text-[10px] font-extrabold text-emerald-300 xl:inline-flex"
                  title="TURN relay active for mobile 4G/5G networks"
                >
                  <Wifi className="h-3 w-3" /> HD Relay
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  const next = !autoShareSpeaker;
                  setAutoShareSpeaker(next);
                  if (!next) stopSharedSpeaker();
                }}
                className={`hidden items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition xl:inline-flex ${
                  autoShareSpeaker
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                    : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
                }`}
                title="Automatically show the speaking student's camera to all classmates (optional)"
              >
                {autoShareSpeaker ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                {autoShareSpeaker ? "Speaker Cam Shared" : "Private Cams"}
              </button>

              <button
                type="button"
                onClick={copyJoinLink}
                className="hidden items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/10 sm:inline-flex"
              >
                {copiedLink ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copiedLink ? "Copied" : "Copy Link"}
              </button>

              <button
                type="button"
                onClick={() => setCompactGrid((v) => !v)}
                className="hidden items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/10 md:inline-flex"
                title="Toggle compact cam wall"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                {compactGrid ? "Standard" : "Wall"}
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !muteOnJoin;
                  setMuteOnJoin(next);
                  broadcast("room-settings", { muteOnJoin: next });
                }}
                className={`hidden items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition xl:inline-flex ${
                  muteOnJoin
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                    : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
                }`}
                title="Automatically mute new students when they enter the room"
              >
                <MicOff className="h-3 w-3" />
                {muteOnJoin ? "Mute on Join: ON" : "Mute on Join"}
              </button>

              {studentPeers.length > 0 && (
                <button
                  type="button"
                  onClick={() => muteStudent("ALL")}
                  className="hidden items-center gap-1 rounded-xl border border-amber-400/30 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 lg:inline-flex"
                >
                  <MicOff className="h-3 w-3" /> Mute All
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {announcementBanner && (
        <div className="flex items-center justify-between gap-3 border-b border-amber-400/30 bg-amber-500/20 px-4 py-2 text-xs font-bold text-amber-100">
          <div className="flex min-w-0 items-center gap-2">
            <Megaphone className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="truncate">{announcementBanner}</span>
          </div>
          {isHost && (
            <button
              type="button"
              onClick={() => {
                setAnnouncementBanner(null);
                broadcast("announcement", { text: "" });
              }}
              className="shrink-0 rounded-lg p-1 text-amber-200 hover:bg-white/10"
              title="Clear pinned banner"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {mediaError && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/30 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-100">
          <div className="flex min-w-0 items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="truncate sm:whitespace-normal">{mediaError}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={mediaLoading}
              onClick={retryMedia}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-[#0B1221] hover:bg-amber-300 disabled:opacity-60"
            >
              {mediaLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              Retry
            </button>
            <button
              type="button"
              onClick={() => setMediaError(null)}
              className="rounded-lg p-1 text-amber-200 hover:bg-white/10"
              aria-label="Dismiss media alert"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {audioBlockedNotice && (
        <div className="flex items-center justify-center gap-2 bg-amber-500/20 px-4 py-1.5 text-xs font-semibold text-amber-200">
          <span>Tap anywhere to enable live class audio.</span>
          <button
            type="button"
            onClick={() => setAudioBlockedNotice(false)}
            className="underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Teacher Numbered Hand-Raise Queue Strip */}
      {isHost && handQueue.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/30 bg-amber-500/15 px-4 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 font-extrabold text-amber-300">
              <Hand className="h-3.5 w-3.5" /> Hand Queue ({handQueue.length}):
            </span>
            {handQueue.slice(0, 4).map((item, idx) => (
              <button
                key={item.peerId}
                type="button"
                onClick={() => setSpotlightPeerId(item.peerId)}
                className="rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-100 hover:bg-amber-400/30"
              >
                {idx + 1}. {item.name}
              </button>
            ))}
            {handQueue.length > 4 && (
              <span className="text-[11px] font-bold text-amber-200/80">
                +{handQueue.length - 4} more
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={callNextHand}
            className="shrink-0 rounded-xl bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-[#0B1221] hover:bg-amber-300"
          >
            Call Next →
          </button>
        </div>
      )}

      {/* Main Content Stage + Optional Chat Drawer */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main className="relative min-w-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {/* Floating Emoji Reactions Overlay */}
          {reactions.length > 0 && (
            <div className="pointer-events-none absolute inset-0 z-40 overflow-hidden">
              <style>{`@keyframes apexFloatUp { 0% { transform: translateY(0) scale(0.85); opacity: 0; } 12% { opacity: 1; transform: translateY(-20px) scale(1.1); } 100% { transform: translateY(-260px) scale(1); opacity: 0; } }`}</style>
              {reactions.map((r) => (
                <div
                  key={r.id}
                  style={{
                    left: `${r.leftPct}%`,
                    bottom: "24px",
                    animation: "apexFloatUp 3.1s ease-out forwards",
                  }}
                  className="absolute flex flex-col items-center gap-0.5"
                >
                  <span className="text-3xl drop-shadow-lg">{r.emoji}</span>
                  <span className="rounded-full bg-black/70 px-2 py-0.5 text-[9px] font-bold text-white backdrop-blur">
                    {r.senderName}
                  </span>
                </div>
              ))}
            </div>
          )}
          {whiteboardOpen ? (
            <div className="flex h-full flex-col gap-3">
              <div className="min-h-[320px] flex-1">
                <LiveWhiteboard
                  canDraw={isHost}
                  incomingStrokeRef={wbStrokeHandlerRef}
                  incomingClearRef={wbClearHandlerRef}
                  onEmitStroke={(stroke) => broadcast("whiteboard-draw", { stroke })}
                  onEmitClear={() => broadcast("whiteboard-clear", {})}
                  onClose={
                    isHost
                      ? () => {
                          setWhiteboardOpen(false);
                          broadcast("whiteboard-toggle", { open: false });
                        }
                      : undefined
                  }
                />
              </div>
            </div>
          ) : isHost ? (
            /* ================= TEACHER VIEW: ALL STUDENT CAMS + CLICK-TO-SPOTLIGHT ================= */
            spotlightPeer ? (
              <div className="flex h-full flex-col gap-3">
                {/* Large Spotlight Student Screen */}
                <div
                  className={`relative flex-1 min-h-[260px] overflow-hidden rounded-3xl bg-slate-900 transition-all duration-150 ${
                    spotlightPeer.speaking
                      ? "border-4 border-red-500 ring-4 ring-red-500/45 shadow-[0_0_32px_rgba(239,68,68,0.65)]"
                      : "border-2 border-indigo-400/60"
                  }`}
                >
                  {spotlightPeer.stream && spotlightPeer.camOn ? (
                    <StreamVideo
                      stream={spotlightPeer.stream}
                      className="h-full w-full object-contain bg-black"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-300">
                      <div className="flex h-24 w-24 items-center justify-center rounded-full bg-indigo-500/25 text-3xl font-extrabold text-white">
                        {getInitials(spotlightPeer.name) || "S"}
                      </div>
                      <p className="text-sm font-bold">{spotlightPeer.name}</p>
                      <p className="text-xs text-slate-400">Camera turned off</p>
                    </div>
                  )}

                  {/* Spotlight Top Controls */}
                  <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-black/70 px-3 py-1.5 text-xs font-extrabold backdrop-blur">
                        {spotlightPeer.name}
                        {spotlightPeer.college ? (
                          <span className="font-medium text-slate-300">• {spotlightPeer.college}</span>
                        ) : null}
                      </span>
                      {spotlightPeer.speaking && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-extrabold text-white animate-pulse">
                          <Volume2 className="h-3 w-3" /> SPEAKING
                        </span>
                      )}
                      {spotlightPeer.handRaised && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-extrabold text-[#0B1221]">
                          <Hand className="h-3 w-3" /> Hand Raised
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          sharedSpeakerPeerId === spotlightPeer.peerId
                            ? stopSharedSpeaker()
                            : shareSpeakerToClass(spotlightPeer)
                        }
                        className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold backdrop-blur transition ${
                          sharedSpeakerPeerId === spotlightPeer.peerId
                            ? "bg-emerald-600 text-white hover:bg-emerald-700"
                            : "bg-black/70 text-emerald-300 hover:bg-black/90"
                        }`}
                        title="Optionally broadcast this student's camera to all classmates"
                      >
                        {sharedSpeakerPeerId === spotlightPeer.peerId ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" /> Hide from Class
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" /> Show to Class
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => muteStudent(spotlightPeer.peerId)}
                        className="inline-flex items-center gap-1 rounded-xl bg-black/70 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-black/90 backdrop-blur"
                      >
                        <MicOff className="h-3.5 w-3.5" /> Mute
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          broadcast("teacher-cam-off", { toPeerId: spotlightPeer.peerId })
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-black/70 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-black/90 backdrop-blur"
                        title="Turn off student camera"
                      >
                        <VideoOff className="h-3.5 w-3.5" /> Cam Off
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          broadcast("teacher-kick", { toPeerId: spotlightPeer.peerId });
                          removePeer(spotlightPeer.peerId);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-600/90 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                        title="Remove student from live room"
                      >
                        <UserX className="h-3.5 w-3.5" /> Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpotlightPeerId(null)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#2B4EFF] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
                      >
                        <LayoutGrid className="h-3.5 w-3.5" /> Back to All Cams
                      </button>
                    </div>
                  </div>
                </div>

                {/* Thumbnail Strip of Other Online Students */}
                {studentPeers.length > 1 && (
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {studentPeers.map((sp) => (
                      <button
                        key={sp.peerId}
                        type="button"
                        onClick={() => setSpotlightPeerId(sp.peerId)}
                        className={`relative h-24 w-36 shrink-0 overflow-hidden rounded-2xl bg-slate-900 text-left transition-all ${
                          sp.speaking
                            ? "border-4 border-red-500 ring-2 ring-red-500/50 shadow-[0_0_16px_rgba(239,68,68,0.55)]"
                            : sp.peerId === spotlightPeerId
                              ? "border-2 border-[#2B4EFF]"
                              : "border border-white/15 hover:border-white/40"
                        }`}
                      >
                        {sp.stream && sp.camOn ? (
                          <StreamVideo
                            stream={sp.stream}
                            muted={sp.peerId === spotlightPeerId}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-sm font-extrabold text-slate-300">
                            {getInitials(sp.name) || "S"}
                          </div>
                        )}
                        <span className="absolute bottom-1 left-1 right-1 truncate rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold">
                          {sp.name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* ALL ONLINE STUDENTS IN ONE SCREEN */
              <div className="space-y-3">
                {studentPeers.length === 0 ? (
                  <div className="flex min-h-[55vh] flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-white/5 p-8 text-center">
                    <Users className="h-10 w-10 text-indigo-400" />
                    <h2 className="mt-3 text-lg font-extrabold">
                      Waiting for students to join with their camera...
                    </h2>
                    <p className="mt-1 max-w-md text-xs text-slate-400">
                      As soon as students open this class from their mobile or laptop, every live
                      camera appears right here. Click any student to zoom into full screen. Speaking
                      students highlight automatically with a <strong className="text-red-400">RED border</strong>.
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={copyJoinLink}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
                      >
                        {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {copiedLink ? "Join Link Copied!" : "Copy Class Join Link"}
                      </button>
                      <button
                        type="button"
                        onClick={() => broadcast("host-ready", {})}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Ping Online Students
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className={`grid gap-3 ${teacherGridCols}`}>
                    {studentPeers.map((sp) => (
                      <div
                        key={sp.peerId}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSpotlightPeerId(sp.peerId)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") setSpotlightPeerId(sp.peerId);
                        }}
                        className={`group relative aspect-video cursor-pointer overflow-hidden rounded-2xl bg-slate-900 transition-all duration-150 ${
                          sp.speaking
                            ? "border-4 border-red-500 ring-4 ring-red-500/45 shadow-[0_0_26px_rgba(239,68,68,0.65)]"
                            : sp.handRaised
                              ? "border-2 border-amber-400 ring-2 ring-amber-400/35"
                              : "border border-white/15 hover:border-[#2B4EFF]"
                        }`}
                      >
                        {sp.stream && sp.camOn ? (
                          <StreamVideo
                            stream={sp.stream}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-800 to-slate-900">
                            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500/25 text-base font-extrabold text-white">
                              {getInitials(sp.name) || "S"}
                            </div>
                            <span className="text-[10px] font-semibold text-slate-400">
                              {sp.stream ? "Camera Off" : "Connecting..."}
                            </span>
                          </div>
                        )}

                        {/* Top Status Badges */}
                        <div className="pointer-events-none absolute top-2 left-2 right-2 flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5">
                            {sp.speaking && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white animate-pulse">
                                <Volume2 className="h-3 w-3" /> SPEAKING
                              </span>
                            )}
                            {sp.handRaised && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-[#0B1221]">
                                <Hand className="h-3 w-3" /> Raised
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <span
                              className={`h-2.5 w-2.5 rounded-full ring-2 ring-black/60 ${
                                sp.networkQuality === "poor"
                                  ? "bg-red-500"
                                  : sp.networkQuality === "fair"
                                    ? "bg-amber-400"
                                    : "bg-emerald-400"
                              }`}
                              title={`Signal: ${sp.networkQuality ?? "good"}`}
                            />
                            <span className="rounded-lg bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100">
                              <Maximize2 className="h-3.5 w-3.5" />
                            </span>
                          </div>
                        </div>

                        {/* Bottom Student Name Overlay */}
                        <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2.5 pt-5 pb-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-white">
                              {sp.name}
                            </p>
                            {sp.college && (
                              <p className="truncate text-[10px] text-slate-300">{sp.college}</p>
                            )}
                          </div>
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                              sp.micOn
                                ? sp.speaking
                                  ? "bg-red-600 text-white"
                                  : "bg-white/20 text-white"
                                : "bg-rose-900/80 text-rose-300"
                            }`}
                          >
                            {sp.micOn ? (
                              <Mic className="h-3 w-3" />
                            ) : (
                              <MicOff className="h-3 w-3" />
                            )}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Teacher Self-View PiP */}
                <div
                  className={`fixed bottom-20 right-4 z-20 hidden w-44 overflow-hidden rounded-2xl bg-slate-900 shadow-2xl sm:block ${
                    localSpeaking
                      ? "border-4 border-red-500 ring-2 ring-red-500/45"
                      : "border border-white/25"
                  }`}
                >
                  <div className="aspect-video relative">
                    {localStream && (camOn || screenSharing) ? (
                      <StreamVideo
                        stream={localStream}
                        muted
                        mirrored={facingMode === "user" && !screenSharing}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs font-bold text-slate-400">
                        {getInitials(viewer.name)} (You)
                      </div>
                    )}
                    <span className="absolute bottom-1 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold">
                      You {screenSharing ? "(Screen)" : "(Teacher)"}
                    </span>
                  </div>
                </div>
              </div>
            )
          ) : (
            /* ================= STUDENT VIEW: FULL-SCREEN SHARE + TEACHER CORNER CAM + PRIVACY ROSTER ================= */
            <div className="relative flex h-full flex-col gap-3">
              <div
                ref={stageRef}
                className={`relative flex-1 min-h-[300px] overflow-hidden rounded-3xl bg-slate-950 ${
                  hostPeer?.speaking
                    ? "border-4 border-red-500 ring-4 ring-red-500/35"
                    : "border border-white/15"
                }`}
              >
                {/* MAIN FULL STAGE: Teacher's Computer Screen when sharing, else Teacher's Live Cam */}
                {hostStreamsMeta.screenSharing && remoteHostScreenStream ? (
                  <StreamVideo
                    stream={remoteHostScreenStream}
                    className="h-full w-full object-contain bg-black"
                  />
                ) : (remoteHostCamStream ?? hostPeer?.stream) ? (
                  <StreamVideo
                    stream={remoteHostCamStream ?? hostPeer?.stream ?? null}
                    className="h-full w-full object-contain bg-black"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-slate-300">
                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-indigo-500/20 text-2xl font-extrabold text-white">
                      {getInitials(liveClass.teacherName ?? "T")}
                    </div>
                    <p className="text-base font-extrabold">{liveClass.teacherName ?? "Teacher"}</p>
                    <p className="max-w-sm text-xs text-slate-400">
                      {liveClass.status === "ENDED"
                        ? "This live class has ended."
                        : "Waiting for the teacher's live screen or camera..."}
                    </p>
                  </div>
                )}

                {/* Top-Left Live Badge + Top-Right Fullscreen Button */}
                <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-black/75 px-3 py-1.5 text-xs font-extrabold backdrop-blur">
                    {hostStreamsMeta.screenSharing && remoteHostScreenStream ? (
                      <>
                        <MonitorUp className="h-3.5 w-3.5 text-emerald-400" />
                        {liveClass.teacherName ?? "Faculty"}&apos;s Screen
                      </>
                    ) : (
                      <>{liveClass.teacherName ?? "Faculty"} (Teacher)</>
                    )}
                  </span>
                  {hostPeer?.speaking && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-extrabold text-white animate-pulse">
                      <Volume2 className="h-3 w-3" /> SPEAKING
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={toggleStageFullscreen}
                  className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 rounded-xl bg-black/75 px-2.5 py-1.5 text-[11px] font-extrabold text-white backdrop-blur transition hover:bg-black/95"
                  title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Stage"}
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">{isFullscreen ? "Exit" : "Fullscreen"}</span>
                </button>

                {/* Optional Speaker Student Cam (ONLY visible when Teacher turns ON "Show to Class"!) */}
                {remoteSpotlightStream && hostStreamsMeta.spotlightName && (
                  <div className="absolute top-12 right-3 w-36 overflow-hidden rounded-2xl border-4 border-red-500 bg-slate-950 shadow-[0_0_24px_rgba(239,68,68,0.6)] sm:w-48">
                    <div className="relative aspect-video">
                      <StreamVideo
                        stream={remoteSpotlightStream}
                        muted
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 right-1 truncate rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300">
                        Speaking: {hostStreamsMeta.spotlightName}
                      </span>
                    </div>
                  </div>
                )}

                {/* Corner-Cycling / Minimizable Teacher LIVE FACE CAM PiP during screen share */}
                {hostStreamsMeta.screenSharing && remoteHostScreenStream && (remoteHostCamStream ?? hostPeer?.stream) && (
                  teacherPipCorner === "hidden" ? (
                    <button
                      type="button"
                      onClick={cycleTeacherPip}
                      className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/60 bg-black/80 px-3 py-1.5 text-[11px] font-extrabold text-white backdrop-blur hover:bg-black"
                    >
                      <Video className="h-3.5 w-3.5 text-emerald-400" />
                      Show Teacher Cam
                    </button>
                  ) : (
                    <div
                      className={`group absolute z-20 w-32 overflow-hidden rounded-2xl bg-slate-900 shadow-2xl transition-all sm:w-52 ${
                        teacherPipCorner === "bottom-left"
                          ? "bottom-3 left-3"
                          : teacherPipCorner === "top-left"
                            ? "top-12 left-3"
                            : teacherPipCorner === "top-right"
                              ? "top-12 right-3"
                              : "bottom-20 right-3 sm:bottom-28"
                      } ${
                        hostPeer?.speaking
                          ? "border-4 border-red-500 ring-2 ring-red-500/50 shadow-[0_0_22px_rgba(239,68,68,0.6)]"
                          : "border-2 border-indigo-400/70"
                      }`}
                    >
                      <div className="relative aspect-video">
                        <StreamVideo
                          stream={remoteHostCamStream ?? hostPeer?.stream ?? null}
                          muted
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={cycleTeacherPip}
                          className="absolute top-1 right-1 inline-flex items-center gap-1 rounded-lg bg-black/80 px-1.5 py-0.5 text-[9px] font-extrabold text-white hover:bg-black"
                          title="Move Teacher Cam corner (or hide)"
                        >
                          <Move className="h-2.5 w-2.5" /> Move
                        </button>
                        <span className="absolute bottom-1 left-1 right-1 truncate rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                          {liveClass.teacherName ?? "Teacher"} • Live Cam
                        </span>
                      </div>
                    </div>
                  )
                )}

                {/* Bottom-Right: Student Self-View PiP */}
                <div
                  className={`absolute bottom-3 right-3 w-24 overflow-hidden rounded-2xl bg-slate-950 shadow-2xl transition-all sm:w-36 ${
                    localSpeaking
                      ? "border-4 border-red-500 ring-2 ring-red-500/50 shadow-[0_0_18px_rgba(239,68,68,0.65)]"
                      : "border border-white/25"
                  }`}
                >
                  <div className="relative aspect-video">
                    {localStream && camOn ? (
                      <StreamVideo
                        stream={localStream}
                        muted
                        mirrored={facingMode === "user"}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] font-bold text-slate-400">
                        Cam Off
                      </div>
                    )}
                    <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold">
                      {localSpeaking ? "Speaking" : "You"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Student-Only Privacy-First Class Roster Sidebar (NAMES ONLY — Red Border when Mic Active!) */}
        {!isHost && rosterOpen && !chatOpen && (
          <aside className="fixed inset-y-14 right-0 z-30 flex w-64 shrink-0 flex-col border-l border-white/10 bg-[#0B1221] shadow-2xl lg:static lg:z-auto lg:shadow-none">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-200">
                <Users className="h-3.5 w-3.5 text-emerald-400" />
                Classmates ({Math.max(1, classRoster.length)})
              </h3>
              <button
                type="button"
                onClick={() => setRosterOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="border-b border-white/5 px-4 py-2 text-[10px] text-slate-400">
              Classmate cameras stay private. Active mics glow <strong className="text-red-400">red</strong>.
            </p>
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {/* Self entry */}
              <div
                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition ${
                  localSpeaking
                    ? "border-2 border-red-500 bg-red-500/15 shadow-[0_0_12px_rgba(239,68,68,0.4)]"
                    : "border border-white/10 bg-white/5"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-extrabold text-white">{viewer.name} (You)</p>
                </div>
                {micOn ? (
                  <Mic className={`h-3.5 w-3.5 shrink-0 ${localSpeaking ? "text-red-400 animate-pulse" : "text-emerald-400"}`} />
                ) : (
                  <MicOff className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                )}
              </div>

              {classRoster
                .filter((r) => r.peerId !== peerIdRef.current)
                .map((r) => (
                  <div
                    key={r.peerId}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition ${
                      r.speaking || r.micOn
                        ? r.speaking
                          ? "border-2 border-red-500 bg-red-500/15 shadow-[0_0_14px_rgba(239,68,68,0.45)]"
                          : "border border-red-500/50 bg-red-500/5"
                        : "border border-white/10 bg-white/5"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-100">{r.name}</p>
                      {r.handRaised && (
                        <p className="text-[9px] font-bold text-amber-300">✋ Hand raised</p>
                      )}
                    </div>
                    {r.micOn ? (
                      <Mic className={`h-3.5 w-3.5 shrink-0 ${r.speaking ? "text-red-400 animate-pulse" : "text-red-300"}`} />
                    ) : (
                      <MicOff className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    )}
                  </div>
                ))}
            </div>
          </aside>
        )}

        {/* Live Classroom Chat Sidebar */}
        {chatOpen && (
          <aside className="flex w-full max-w-xs shrink-0 flex-col border-l border-white/10 bg-[#0B1221]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-200">
                Class Chat
              </h3>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
              {messages.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No messages yet. Ask a doubt or greet the class!
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl px-3 py-2 text-xs ${
                      m.isHost
                        ? "border border-indigo-400/30 bg-indigo-500/15"
                        : "bg-white/5"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className={`font-extrabold ${m.isHost ? "text-amber-300" : "text-slate-300"}`}>
                        {m.senderName} {m.isHost ? "• Teacher" : ""}
                      </span>
                      <span className="text-slate-500">{m.ts}</span>
                    </div>
                    <p className="mt-0.5 text-slate-100 break-words">{m.text}</p>
                  </div>
                ))
              )}
            </div>

            {isHost && (
              <div className="flex flex-wrap gap-1.5 border-t border-white/10 bg-white/[0.03] px-3 pt-2 pb-1">
                {TEACHER_CHAT_SNIPPETS.map((snippet, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => sendChatText(snippet)}
                    className="max-w-full truncate rounded-lg border border-indigo-400/30 bg-indigo-500/15 px-2 py-1 text-[10px] font-bold text-indigo-200 hover:bg-indigo-500/30"
                    title={`Send: ${snippet}`}
                  >
                    {snippet.length > 28 ? `${snippet.slice(0, 28)}…` : snippet}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={sendChat}
              className="flex items-center gap-2 border-t border-white/10 p-3"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type message..."
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white outline-none placeholder:text-slate-500 focus:border-[#2B4EFF]"
              />
              <button
                type="submit"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2B4EFF] text-white hover:bg-[#1E38CC]"
                aria-label="Send chat message"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </aside>
        )}
      </div>

      {/* Bottom Control Dock (Mobile & Laptop Friendly) */}
      <footer className="flex shrink-0 items-center justify-center gap-2 border-t border-white/10 bg-[#0B1221] px-3 py-3 sm:gap-3">
        <button
          type="button"
          onClick={toggleMic}
          className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
            micOn
              ? localSpeaking
                ? "bg-red-600 text-white ring-2 ring-red-400"
                : "bg-white/10 text-white hover:bg-white/20"
              : "bg-rose-600 text-white"
          }`}
          title={micOn ? "Mute Mic" : "Unmute Mic"}
        >
          {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        </button>

        <button
          type="button"
          onClick={toggleCam}
          className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
            camOn ? "bg-white/10 text-white hover:bg-white/20" : "bg-rose-600 text-white"
          }`}
          title={camOn ? "Turn Camera Off" : "Turn Camera On"}
        >
          {camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </button>

        <button
          type="button"
          onClick={flipCamera}
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-white hover:bg-white/20 sm:hidden"
          title="Flip Camera"
        >
          <SwitchCamera className="h-5 w-5" />
        </button>

        {isHost ? (
          <>
            <button
              type="button"
              onClick={toggleScreenShare}
              className={`flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-bold transition ${
                screenSharing
                  ? "bg-emerald-600 text-white"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
              title="Share Screen"
            >
              <MonitorUp className="h-5 w-5" />
              <span className="hidden sm:inline">{screenSharing ? "Stop Share" : "Share Screen"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAnnounceDraft(announcementBanner ?? "");
                setAnnounceOpen(true);
              }}
              className="flex h-11 items-center gap-1.5 rounded-2xl bg-amber-500/20 px-3.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/30"
              title="Post Live Announcement"
            >
              <Megaphone className="h-5 w-5" />
              <span className="hidden sm:inline">Announce</span>
            </button>
            <button
              type="button"
              onClick={() => setPollOpen((v) => !v)}
              className={`flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-bold transition ${
                pollOpen || activePoll?.active
                  ? "bg-indigo-600 text-white"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
              title="Launch Live Poll (A/B/C/D)"
            >
              <BarChart3 className="h-5 w-5" />
              <span className="hidden md:inline">Poll</span>
            </button>
            <button
              type="button"
              onClick={toggleRecording}
              className={`flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-bold transition ${
                recording
                  ? "bg-red-600 text-white animate-pulse"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
              title="Record class locally to your computer (.webm)"
            >
              <Circle className={`h-4 w-4 ${recording ? "fill-white" : "fill-red-500 text-red-500"}`} />
              <span className="hidden md:inline tabular-nums">
                {recording
                  ? `REC ${String(Math.floor(recSeconds / 60)).padStart(2, "0")}:${String(
                      recSeconds % 60
                    ).padStart(2, "0")}`
                  : "Record"}
              </span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={toggleHand}
              className={`flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-bold transition ${
                handRaised
                  ? "bg-amber-400 text-[#0B1221]"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
              title="Raise Hand"
            >
              <Hand className="h-5 w-5" />
              <span className="hidden sm:inline">{handRaised ? "Hand Up" : "Raise Hand"}</span>
            </button>
            <div className="hidden items-center gap-0.5 rounded-2xl border border-white/10 bg-white/5 p-1 sm:flex">
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => sendReaction(emoji)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-base transition hover:scale-110 hover:bg-white/15"
                  title={`React ${emoji}`}
                  aria-label={`Send reaction ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => sendReaction("👍")}
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-white hover:bg-white/20 sm:hidden"
              title="Send 👍 reaction"
            >
              <Smile className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !audioOnlySaver;
                setAudioOnlySaver(next);
                if (next) {
                  localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = false));
                  setCamOn(false);
                  broadcast("state", {
                    micOn: micOnRef.current,
                    camOn: false,
                    speaking: speakingRef.current,
                    handRaised: handRef.current,
                  });
                } else {
                  toggleCam();
                }
              }}
              className={`flex h-11 items-center gap-1.5 rounded-2xl px-3 text-xs font-bold transition ${
                audioOnlySaver
                  ? "bg-emerald-600 text-white"
                  : "bg-white/10 text-slate-200 hover:bg-white/20"
              }`}
              title="Audio-only data saver mode for slow 4G/5G"
            >
              <Wifi className="h-4 w-4" />
              <span className="hidden md:inline">{audioOnlySaver ? "Audio Saver ON" : "Data Saver"}</span>
            </button>
          </>
        )}

        {!isHost && (
          <button
            type="button"
            onClick={() => {
              setChatOpen(false);
              setRosterOpen((v) => !v);
            }}
            className={`flex h-11 items-center gap-1.5 rounded-2xl px-3 text-xs font-bold transition ${
              rosterOpen && !chatOpen ? "bg-[#2B4EFF] text-white" : "bg-white/10 text-white hover:bg-white/20"
            }`}
            title="Show classmates name list"
          >
            <Users className="h-4.5 w-4.5" />
            <span>{Math.max(1, classRoster.length)}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setChatOpen((v) => !v);
            setUnreadChat(0);
          }}
          className={`relative flex h-11 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-bold transition ${
            chatOpen ? "bg-[#2B4EFF] text-white" : "bg-white/10 text-white hover:bg-white/20"
          }`}
          title="Open Chat"
        >
          <MessageSquare className="h-5 w-5" />
          <span className="hidden sm:inline">Chat</span>
          {unreadChat > 0 && !chatOpen && (
            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-extrabold text-white">
              {unreadChat}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={leaveRoom}
          className="flex h-11 items-center gap-1.5 rounded-2xl bg-rose-600 px-4 text-xs font-extrabold text-white transition hover:bg-rose-700"
          title="Leave Class"
        >
          <PhoneOff className="h-4.5 w-4.5" />
          <span>Leave</span>
        </button>
      </footer>

      {/* Reusable Professional Stop / End Live Class Modal */}
      <EndClassConfirmModal
        open={endClassModalOpen && isHost}
        title={liveClass.title}
        roomCode={liveClass.roomCode}
        onlineCount={studentPeers.length}
        loading={updatingStatus}
        error={endClassError}
        onCancel={() => setEndClassModalOpen(false)}
        onConfirm={() => updateClassStatus("ENDED")}
      />

      {/* Post-Class Attendance Summary Modal (with Present/Absent + CSV Export) */}
      <SessionSummaryModal
        open={summaryOpen && isHost}
        loading={summaryLoading}
        data={summaryData}
        error={summaryError}
        onClose={() => setSummaryOpen(false)}
        onExitRoom={leaveRoom}
      />

      {/* In-Class Live Poll Panel (A/B/C/D) */}
      {pollOpen && (
        <LivePollPanel
          isHost={isHost}
          poll={activePoll}
          myPeerId={peerIdRef.current}
          onStartPoll={(question, options) => {
            const newPoll: LivePollState = {
              id: `poll-${Date.now()}`,
              question,
              options,
              votes: {},
              active: true,
            };
            setActivePoll(newPoll);
            broadcast("poll-start", { poll: newPoll });
          }}
          onVote={(pollId, option) => {
            setActivePoll((prev) =>
              prev && prev.id === pollId
                ? { ...prev, votes: { ...prev.votes, [peerIdRef.current]: option } }
                : prev
            );
            broadcast("poll-vote", { pollId, option });
          }}
          onEndPoll={() => {
            setActivePoll((prev) => (prev ? { ...prev, active: false } : prev));
            broadcast("poll-end", {});
          }}
          onClose={() => setPollOpen(false)}
        />
      )}

      {/* Post-Class 1-Tap Student Rating Modal */}
      <ClassFeedbackModal
        open={feedbackOpen && !isHost}
        classId={liveClass.id}
        classTitle={liveClass.title}
        onDone={finalizeLeave}
      />

      {/* Teacher Live Announcement Broadcast Modal */}
      {announceOpen && isHost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const txt = announceDraft.trim();
              setSendingAnnounce(true);
              try {
                setAnnouncementBanner(txt || null);
                broadcast("announcement", { text: txt });
                if (saveAnnounceToCourse && liveClass.courseId && txt) {
                  await fetch(`/api/courses/${liveClass.courseId}/announcements`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      title: "Live Class Update",
                      message: txt,
                      pinned: true,
                    }),
                  }).catch(() => null);
                }
                setAnnounceOpen(false);
              } finally {
                setSendingAnnounce(false);
              }
            }}
            className="w-full max-w-md rounded-3xl border border-white/15 bg-[#0B1221] p-6 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold">
                <Megaphone className="h-4 w-4 text-amber-400" /> Broadcast Announcement
              </h3>
              <button type="button" onClick={() => setAnnounceOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Pins a live banner at the top of every online student&apos;s screen instantly.
            </p>
            <textarea
              rows={3}
              value={announceDraft}
              onChange={(e) => setAnnounceDraft(e.target.value)}
              placeholder="e.g. Solve Question 12–18 in your notebook. Next class tomorrow at 7:00 PM IST."
              className="mt-3 w-full rounded-xl border border-white/15 bg-white/5 p-3 text-xs text-white outline-none focus:border-amber-400"
            />
            {liveClass.courseId && (
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={saveAnnounceToCourse}
                  onChange={(e) => setSaveAnnounceToCourse(e.target.checked)}
                  className="h-4 w-4 accent-amber-400"
                />
                Also save to course announcements feed
              </label>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAnnounceOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingAnnounce}
                className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-[#0B1221] hover:bg-amber-400"
              >
                {sendingAnnounce ? "Broadcasting..." : "Pin & Broadcast"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
