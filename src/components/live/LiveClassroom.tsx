"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  Copy,
  Hand,
  LayoutGrid,
  Loader2,
  Maximize2,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Square,
  SwitchCamera,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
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
}

interface ChatMessage {
  id: string;
  senderName: string;
  isHost: boolean;
  text: string;
  ts: string;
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
  const [connStatus, setConnStatus] = useState<"idle" | "connecting" | "connected" | "error">("idle");
  const [copiedLink, setCopiedLink] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [audioBlockedNotice, setAudioBlockedNotice] = useState(false);
  const [announcementBanner, setAnnouncementBanner] = useState<string | null>(
    initialClass.courseAnnouncement ?? null
  );
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announceDraft, setAnnounceDraft] = useState("");
  const [saveAnnounceToCourse, setSaveAnnounceToCourse] = useState(true);
  const [sendingAnnounce, setSendingAnnounce] = useState(false);

  // Local media state
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [screenSharing, setScreenSharing] = useState(false);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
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

  // Keep latest local media state in refs for signaling callbacks
  const micOnRef = useRef(micOn);
  const camOnRef = useRef(camOn);
  const speakingRef = useRef(localSpeaking);
  const handRef = useRef(handRaised);
  micOnRef.current = micOn;
  camOnRef.current = camOn;
  speakingRef.current = localSpeaking;
  handRef.current = handRaised;

  // Escape key exits spotlight view
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSpotlightPeerId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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

  // Acquire camera + microphone safely (mobile & laptop friendly)
  const acquireMedia = useCallback(
    async (mode: "user" | "environment" = "user", wantVideo = true, wantAudio = true) => {
      setMediaError(null);
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setMediaError(
          "Your browser does not support live camera/mic access. Use Chrome, Safari, or Edge over HTTPS."
        );
        return null;
      }
      try {
        // Low-bandwidth crisp constraints so teacher can view MANY student cams smoothly!
        const constraints: MediaStreamConstraints = {
          audio: wantAudio
            ? {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : false,
          video: wantVideo
            ? isHost
              ? {
                  facingMode: mode,
                  width: { ideal: 1280, max: 1280 },
                  height: { ideal: 720, max: 720 },
                  frameRate: { ideal: 24, max: 30 },
                }
              : {
                  facingMode: mode,
                  width: { ideal: 480, max: 640 },
                  height: { ideal: 360, max: 480 },
                  frameRate: { ideal: 15, max: 24 },
                }
            : false,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        return stream;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.toLowerCase().includes("denied") || msg.toLowerCase().includes("permission")) {
          setMediaError(
            "Camera/Microphone permission was blocked. Please allow Camera & Mic in your browser address bar and try again."
          );
        } else {
          // Try audio-only fallback so student/teacher can still participate
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            setCamOn(false);
            setMediaError("No camera detected — joined in audio-only mode.");
            return audioOnly;
          } catch {
            setMediaError(
              "Unable to access camera or microphone. Close other apps using the camera and retry."
            );
            return null;
          }
        }
        return null;
      }
    },
    [isHost]
  );

  // Start lobby preview on mount
  useEffect(() => {
    let cancelled = false;
    acquireMedia("user", true, true).then((stream) => {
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
    };
  }, [acquireMedia]);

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
  }, []);

  // Create/get RTCPeerConnection for a remote peer
  const ensurePeerConnection = useCallback(
    (
      remotePeerId: string,
      meta: { userId: string; name: string; college: string; isHost: boolean }
    ) => {
      const existing = pcsRef.current.get(remotePeerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: getIceServers() });
      pcsRef.current.set(remotePeerId, pc);

      // Attach local camera & mic tracks
      const ls = localStreamRef.current;
      if (ls) {
        ls.getTracks().forEach((track) => {
          pc.addTrack(track, ls);
        });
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
          return {
            ...prev,
            [remotePeerId]: { ...cur, stream: remoteStream, connectionState: "connected" },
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

  // Join the Live Realtime Signaling Channel & Room
  const enterRoom = async () => {
    setJoining(true);
    setConnStatus("connecting");
    try {
      let stream = localStreamRef.current;
      if (!stream) {
        stream = await acquireMedia(facingMode, camOn, micOn);
        if (stream) {
          localStreamRef.current = stream;
          setLocalStream(stream);
        }
      }
      // Apply lobby toggle states
      if (stream) {
        stream.getAudioTracks().forEach((t) => (t.enabled = micOn));
        stream.getVideoTracks().forEach((t) => (t.enabled = camOn));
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
          if (pcsRef.current.has(fromId)) removePeer(fromId);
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

      // Handle speaking / mic / cam / handRaised live state
      channel.on("broadcast", { event: "state" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const fromId = String(p.fromPeerId ?? "");
        if (!fromId || fromId === peerIdRef.current) return;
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

      // Peer leave notification
      channel.on("broadcast", { event: "leave" }, ({ payload }) => {
        const p = payload as Record<string, unknown>;
        const fromId = String(p.fromPeerId ?? "");
        if (fromId) removePeer(fromId);
      });

      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnStatus("connected");
          if (isHost) {
            broadcast("host-ready", {});
          } else {
            broadcast("ready", {
              micOn: micOnRef.current,
              camOn: camOnRef.current,
              speaking: false,
              handRaised: false,
            });
          }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnStatus("error");
        }
      });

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
    };
    window.addEventListener("beforeunload", cleanup);
    return () => {
      window.removeEventListener("beforeunload", cleanup);
      cleanup();
    };
  }, []);

  // Controls
  const toggleMic = () => {
    const next = !micOn;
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

  const toggleCam = () => {
    const next = !camOn;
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
    const fresh = await acquireMedia(nextMode, true, micOnRef.current);
    if (!fresh) return;
    const newVideoTrack = fresh.getVideoTracks()[0];
    if (!newVideoTrack) return;

    // Replace video track across ALL active peer connections cleanly
    pcsRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (sender) sender.replaceTrack(newVideoTrack).catch(() => null);
    });

    const oldVideo = localStreamRef.current?.getVideoTracks()[0];
    if (oldVideo) {
      localStreamRef.current?.removeTrack(oldVideo);
      oldVideo.stop();
    }
    if (localStreamRef.current) {
      localStreamRef.current.addTrack(newVideoTrack);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
    } else {
      localStreamRef.current = fresh;
      setLocalStream(fresh);
    }
    fresh.getAudioTracks().forEach((t) => t.stop());
  };

  const toggleScreenShare = async () => {
    if (!isHost) return;
    if (screenSharing) {
      // Stop screen share -> revert to camera track
      screenTrackRef.current?.stop();
      screenTrackRef.current = null;
      setScreenSharing(false);
      const camTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
      pcsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender && camTrack) sender.replaceTrack(camTrack).catch(() => null);
      });
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const displayTrack = displayStream.getVideoTracks()[0];
      if (!displayTrack) return;
      screenTrackRef.current = displayTrack;
      setScreenSharing(true);

      pcsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) sender.replaceTrack(displayTrack).catch(() => null);
      });

      displayTrack.onended = () => {
        setScreenSharing(false);
        screenTrackRef.current = null;
        const camTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
        pcsRef.current.forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === "video");
          if (sender && camTrack) sender.replaceTrack(camTrack).catch(() => null);
        });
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
    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/live-classes/${liveClass.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (res.ok && json.liveClass) {
        setLiveClass((prev) => ({ ...prev, status: json.liveClass.status }));
        broadcast("class-status", { status: json.liveClass.status });
      }
    } finally {
      setUpdatingStatus(false);
    }
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    setChatInput("");
    setMessages((prev) => [
      ...prev.slice(-99),
      {
        id: `${Date.now()}-me`,
        senderName: `${viewer.name} (You)`,
        isHost,
        text,
        ts: new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
      },
    ]);
    broadcast("chat", { text });
  };

  const copyJoinLink = () => {
    const url = `${window.location.origin}/live/${liveClass.id}`;
    navigator.clipboard?.writeText(url).catch(() => null);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const leaveRoom = async () => {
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
              <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-xs font-semibold text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{mediaError}</span>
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

            <button
              type="button"
              disabled={joining}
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

          {connStatus === "connecting" && (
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
                    if (
                      window.confirm(
                        "End and stop this live class for all students? Auto-start will NOT reopen it today."
                      )
                    ) {
                      updateClassStatus("ENDED");
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
                >
                  <Square className="h-3 w-3" /> Stop / End Class
                </button>
              )}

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

      {/* Main Content Stage + Optional Chat Drawer */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main className="relative min-w-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {isHost ? (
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

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => muteStudent(spotlightPeer.peerId)}
                        className="inline-flex items-center gap-1 rounded-xl bg-black/70 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-black/90 backdrop-blur"
                      >
                        <MicOff className="h-3.5 w-3.5" /> Mute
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
                          <span className="rounded-lg bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100">
                            <Maximize2 className="h-3.5 w-3.5" />
                          </span>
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
            /* ================= STUDENT VIEW: TEACHER BIG STAGE + SELF PIP ================= */
            <div className="relative flex h-full flex-col gap-3">
              <div
                className={`relative flex-1 min-h-[280px] overflow-hidden rounded-3xl bg-slate-900 ${
                  hostPeer?.speaking
                    ? "border-4 border-red-500 ring-4 ring-red-500/40"
                    : "border border-white/15"
                }`}
              >
                {hostPeer?.stream ? (
                  <StreamVideo
                    stream={hostPeer.stream}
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
                        : "Waiting for the teacher's live video stream... Your camera is connected and ready!"}
                    </p>
                  </div>
                )}

                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span className="rounded-xl bg-black/70 px-3 py-1.5 text-xs font-extrabold backdrop-blur">
                    {liveClass.teacherName ?? "Faculty"} (Teacher)
                  </span>
                  {hostPeer?.speaking && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-extrabold text-white animate-pulse">
                      <Volume2 className="h-3 w-3" /> SPEAKING
                    </span>
                  )}
                </div>

                {/* Student Self-View PiP (Red border lights up when student speaks!) */}
                <div
                  className={`absolute bottom-3 right-3 w-28 overflow-hidden rounded-2xl bg-slate-950 shadow-2xl sm:w-44 transition-all ${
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
                    <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-bold">
                      {localSpeaking ? "Speaking..." : "You"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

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
          </>
        ) : (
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
