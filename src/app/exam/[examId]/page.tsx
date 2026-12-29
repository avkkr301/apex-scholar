"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Keyboard,
  Languages,
  LayoutGrid,
  Loader2,
  Lock,
  Maximize2,
  Megaphone,
  Moon,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { ExamWatermark } from "@/components/exam/ExamWatermark";
import { ScratchpadCalcDrawer } from "@/components/exam/ScratchpadCalcDrawer";
import { CountdownTimer } from "@/components/student/CountdownTimer";
import { formatDateTime, formatDuration, formatINR, formatTimeTaken } from "@/lib/format";
import type { AttemptStatus, OptionKey, SafeQuestion, ViolationType } from "@/lib/types";

interface ExamSessionPayload {
  studentName?: string;
  exam: {
    id: string;
    code: string;
    title: string;
    category: string;
    durationMinutes: number;
    prizeAmount: number;
    negativeMarks: number;
    maxTabSwitches: number;
    shuffleQuestions?: boolean;
    instructions: string[];
    status: string;
    resultsPublished: boolean;
    broadcastMessage?: string | null;
  };
  attempt: {
    id: string;
    regNo: string;
    startedAt: string;
    expiresAt: string;
    submittedAt?: string;
    status: AttemptStatus;
    answers: Record<string, OptionKey | null>;
    markedForReview: string[];
    tabSwitchCount: number;
    violationCount: number;
  };
  questions: SafeQuestion[];
  optionOrders?: Record<string, OptionKey[]>;
  serverNow: string;
}

const DISPLAY_LABELS: OptionKey[] = ["A", "B", "C", "D"];
const GRACE_SECONDS = 4;

type PaletteFilter = "all" | "unanswered" | "marked";
type SyncState = "saved" | "syncing" | "offline";

function playChime(freq: number, durationMs = 220) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000);
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Audio playback may be restricted by browser autoplay policy
  }
}

function renderFormattedText(text: string, darkMode: boolean) {
  if (!text.includes("`")) return text;
  const parts = text.split(/(```[\s\S]*?```|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("```") && part.endsWith("```")) {
      const code = part.slice(3, -3).replace(/^[a-zA-Z]+\n/, "");
      return (
        <pre
          key={idx}
          className={`my-3 overflow-x-auto rounded-xl border p-3.5 font-mono text-xs leading-relaxed ${
            darkMode
              ? "border-slate-700 bg-slate-950 text-emerald-300"
              : "border-slate-200 bg-slate-900 text-emerald-300"
          }`}
        >
          {code}
        </pre>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className={`rounded-md px-1.5 py-0.5 font-mono text-[0.9em] ${
            darkMode ? "bg-slate-800 text-amber-300" : "bg-slate-100 text-[#2B4EFF]"
          }`}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function ExamArenaPage() {
  const params = useParams<{ examId: string }>();
  const router = useRouter();
  const examId = params.examId;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [waitingLobby, setWaitingLobby] = useState<{
    exam: {
      id: string;
      code: string;
      title: string;
      examDate: string;
      durationMinutes: number;
      prizeAmount: number;
      maxTabSwitches: number;
    };
    regNo: string;
  } | null>(null);
  const [broadcastMessage, setBroadcastMessage] = useState<string | null>(null);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [data, setData] = useState<ExamSessionPayload | null>(null);
  const [started, setStarted] = useState(false);
  const [pledgeChecked, setPledgeChecked] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey | null>>({});
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [visited, setVisited] = useState<Set<string>>(new Set());
  const [paletteFilter, setPaletteFilter] = useState<PaletteFilter>("all");
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [warningModal, setWarningModal] = useState<{ title: string; message: string } | null>(
    null
  );
  const [graceAlert, setGraceAlert] = useState<{
    reason: string;
    type: ViolationType;
    secondsLeft: number;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>("saved");
  const [pendingQueueCount, setPendingQueueCount] = useState(0);
  const [isOnline, setIsOnline] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [finishedStatus, setFinishedStatus] = useState<AttemptStatus | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  // Comfort & productivity state
  const [fontScale, setFontScale] = useState<0 | 1 | 2>(1);
  const [darkMode, setDarkMode] = useState(false);
  const [examLang, setExamLang] = useState<"en" | "hi">("en");
  const [toolsOpen, setToolsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [timerToast, setTimerToast] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [fsSupported, setFsSupported] = useState(true);
  const [screenOk, setScreenOk] = useState(true);
  const [questionTimes, setQuestionTimes] = useState<Record<string, number>>({});

  const clockOffsetRef = useRef(0);
  const lastViolationAtRef = useRef(0);
  const activeRef = useRef(false);
  const finishedRef = useRef(false);
  const expiresAtMsRef = useRef(0);
  const pendingAnswersRef = useRef<Record<string, OptionKey | null>>({});
  const answersRef = useRef<Record<string, OptionKey | null>>({});
  const markedRef = useRef<Set<string>>(new Set());
  const graceIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const gracePendingRef = useRef<{ type: ViolationType; detail: string } | null>(null);
  const warned5MinRef = useRef(false);
  const warned1MinRef = useRef(false);
  const questionEnterRef = useRef<number>(0);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    markedRef.current = marked;
  }, [marked]);

  // Pre-flight system check
  useEffect(() => {
    setFsSupported(Boolean(document.documentElement.requestFullscreen));
    setScreenOk(window.innerWidth >= 640);
    setIsOnline(navigator.onLine);
    try {
      const savedLang = localStorage.getItem("exam_lang_pref");
      if (savedLang === "hi" || savedLang === "en") setExamLang(savedLang);
    } catch {
      // ignore
    }
  }, []);

  const hasBilingualQuestions = useMemo(
    () =>
      (data?.questions ?? []).some((q) =>
        Boolean(q.textHi || (q.optionsHi && Object.keys(q.optionsHi).length > 0))
      ),
    [data?.questions]
  );

  const toggleExamLang = (lang: "en" | "hi") => {
    setExamLang(lang);
    try {
      localStorage.setItem("exam_lang_pref", lang);
    } catch {
      // ignore
    }
  };

  // Track time spent per question (saved locally for post-exam self-analysis)
  useEffect(() => {
    if (!started || finishedStatus || !data) return;
    const currentQId = data.questions[currentIndex]?.id;
    if (!currentQId) return;

    setVisited((prev) => {
      if (prev.has(currentQId)) return prev;
      const next = new Set(prev);
      next.add(currentQId);
      return next;
    });

    questionEnterRef.current = Date.now();
    return () => {
      const elapsed = Math.floor((Date.now() - questionEnterRef.current) / 1000);
      if (elapsed > 0) {
        setQuestionTimes((prev) => {
          const next = { ...prev, [currentQId]: (prev[currentQId] ?? 0) + elapsed };
          try {
            localStorage.setItem(`exam_time_${examId}`, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
    };
  }, [currentIndex, started, finishedStatus, data, examId]);

  const flushPendingAnswers = useCallback(async () => {
    const queued = { ...pendingAnswersRef.current };
    const keys = Object.keys(queued);
    if (keys.length === 0) {
      setSyncState(navigator.onLine ? "saved" : "offline");
      return true;
    }

    setSyncState("syncing");
    try {
      const res = await fetch(`/api/exams/${examId}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_batch",
          answers: queued,
          markedForReview: Array.from(markedRef.current),
        }),
      });
      if (!res.ok) throw new Error("Sync failed");
      const json = await res.json();
      if (json.expiresAt) {
        expiresAtMsRef.current = new Date(json.expiresAt).getTime();
      }
      if (json.autoSubmitted) {
        finishedRef.current = true;
        activeRef.current = false;
        setFinishedStatus(json.status ?? "AUTO_SUBMITTED_TIME");
        return false;
      }
      // Clear only the keys whose values still match what we flushed
      for (const k of keys) {
        if (pendingAnswersRef.current[k] === queued[k]) {
          delete pendingAnswersRef.current[k];
        }
      }
      const left = Object.keys(pendingAnswersRef.current).length;
      setPendingQueueCount(left);
      setSyncState(left === 0 ? "saved" : "syncing");
      try {
        if (data?.attempt.id) {
          if (left === 0) localStorage.removeItem(`exam_queue_${data.attempt.id}`);
          else
            localStorage.setItem(
              `exam_queue_${data.attempt.id}`,
              JSON.stringify(pendingAnswersRef.current)
            );
        }
      } catch {
        // ignore
      }
      return true;
    } catch {
      setSyncState("offline");
      return false;
    }
  }, [data?.attempt.id, examId]);

  const submitExam = useCallback(
    async (reason: "MANUAL" | "TIME_UP" | "CHEAT") => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      activeRef.current = false;
      if (graceIntervalRef.current) {
        clearInterval(graceIntervalRef.current);
        graceIntervalRef.current = null;
      }
      setGraceAlert(null);
      setSubmitting(true);
      try {
        const res = await fetch(`/api/exams/${examId}/attempt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            action: "submit",
            reason,
            answers: answersRef.current,
            markedForReview: Array.from(markedRef.current),
          }),
        });
        const json = await res.json();
        setFinishedStatus(json.status ?? "SUBMITTED");
        try {
          if (data?.attempt.id) localStorage.removeItem(`exam_queue_${data.attempt.id}`);
        } catch {
          // ignore
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      } catch {
        setFinishedStatus(reason === "CHEAT" ? "AUTO_SUBMITTED_CHEAT" : "SUBMITTED");
      } finally {
        setSubmitting(false);
        setConfirmSubmitOpen(false);
      }
    },
    [data?.attempt.id, examId]
  );

  const reportViolation = useCallback(
    async (type: ViolationType, detail: string, countsAsStrike = true) => {
      if (!activeRef.current || finishedRef.current) return;
      const now = Date.now();
      if (countsAsStrike && now - lastViolationAtRef.current < 1500) return;
      if (countsAsStrike) lastViolationAtRef.current = now;

      try {
        const res = await fetch(`/api/exams/${examId}/attempt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "log_violation", type, detail, countsAsStrike }),
        });
        const json = await res.json();
        if (typeof json.tabSwitchCount === "number") {
          setStrikes(json.tabSwitchCount);
        }
        if (json.autoSubmitted) {
          finishedRef.current = true;
          activeRef.current = false;
          setWarningModal(null);
          setGraceAlert(null);
          setFinishedStatus("AUTO_SUBMITTED_CHEAT");
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
          return;
        }
        if (countsAsStrike) {
          if (soundEnabled) playChime(320, 260);
          const max = json.maxTabSwitches ?? data?.exam.maxTabSwitches ?? 3;
          setWarningModal({
            title: `Anti-Cheat Violation Warning (${json.tabSwitchCount}/${max})`,
            message: `${detail}. Switching tabs, exiting fullscreen, or opening AI/Google tools is strictly prohibited. Reaching ${max} strikes will auto-submit your exam immediately.`,
          });
        }
      } catch {
        // ignore transient network error during violation ping
      }
    },
    [data?.exam.maxTabSwitches, examId, soundEnabled]
  );

  const cancelGracePeriod = useCallback(() => {
    if (graceIntervalRef.current) {
      clearInterval(graceIntervalRef.current);
      graceIntervalRef.current = null;
    }
    gracePendingRef.current = null;
    setGraceAlert(null);
  }, []);

  const triggerGraceOrViolation = useCallback(
    (type: ViolationType, detail: string) => {
      if (!activeRef.current || finishedRef.current) return;
      if (graceIntervalRef.current) return; // already counting down

      gracePendingRef.current = { type, detail };
      let left = GRACE_SECONDS;
      setGraceAlert({ reason: detail, type, secondsLeft: left });

      graceIntervalRef.current = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          const pending = gracePendingRef.current;
          cancelGracePeriod();
          if (pending) {
            reportViolation(pending.type, pending.detail, true);
          }
        } else {
          setGraceAlert((prev) => (prev ? { ...prev, secondsLeft: left } : null));
        }
      }, 1000);
    },
    [cancelGracePeriod, reportViolation]
  );

  // Load exam session & measure latency
  useEffect(() => {
    const startPing = performance.now();
    fetch(`/api/exams/${examId}/attempt`, { cache: "no-store" })
      .then(async (res) => {
        setPingMs(Math.round(performance.now() - startPing));
        if (res.status === 401) {
          router.push("/login");
          return null;
        }
        const json = await res.json();
        if (!res.ok) {
          setError(json.error ?? "Unable to load exam.");
          return null;
        }
        if (json.waitingLobby) {
          setWaitingLobby({ exam: json.exam, regNo: json.regNo });
          return null;
        }
        setWaitingLobby(null);
        return json as ExamSessionPayload;
      })
      .then((payload) => {
        if (!payload) return;
        setData(payload);
        setBroadcastMessage(payload.exam.broadcastMessage ?? null);

        // Restore any offline queued answers from localStorage
        let mergedAnswers = { ...(payload.attempt.answers ?? {}) };
        try {
          const savedQueue = localStorage.getItem(`exam_queue_${payload.attempt.id}`);
          if (savedQueue) {
            const parsed = JSON.parse(savedQueue) as Record<string, OptionKey | null>;
            mergedAnswers = { ...mergedAnswers, ...parsed };
            pendingAnswersRef.current = { ...parsed };
            setPendingQueueCount(Object.keys(parsed).length);
          }
          const savedTimes = localStorage.getItem(`exam_time_${examId}`);
          if (savedTimes) {
            setQuestionTimes(JSON.parse(savedTimes));
          }
        } catch {
          // ignore
        }

        setAnswers(mergedAnswers);
        setMarked(new Set(payload.attempt.markedForReview ?? []));
        setStrikes(payload.attempt.tabSwitchCount ?? 0);

        const serverMs = new Date(payload.serverNow).getTime();
        clockOffsetRef.current = serverMs - Date.now();
        expiresAtMsRef.current = new Date(payload.attempt.expiresAt).getTime();
        setRemainingSeconds(
          Math.max(0, Math.floor((expiresAtMsRef.current - serverMs) / 1000))
        );

        if (payload.attempt.status !== "IN_PROGRESS") {
          finishedRef.current = true;
          setFinishedStatus(payload.attempt.status);
        }
      })
      .catch(() => setError("Network error while loading exam."))
      .finally(() => setLoading(false));
  }, [examId, router]);

  // Waiting lobby auto-polls every 10s until admin switches the exam LIVE
  useEffect(() => {
    if (!waitingLobby) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch(`/api/exams/${examId}/attempt`, { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        if (!json.waitingLobby && json.questions) {
          setWaitingLobby(null);
          const payload = json as ExamSessionPayload;
          setData(payload);
          setBroadcastMessage(payload.exam.broadcastMessage ?? null);
          setAnswers(payload.attempt.answers ?? {});
          setMarked(new Set(payload.attempt.markedForReview ?? []));
          setStrikes(payload.attempt.tabSwitchCount ?? 0);
          const serverMs = new Date(payload.serverNow).getTime();
          clockOffsetRef.current = serverMs - Date.now();
          expiresAtMsRef.current = new Date(payload.attempt.expiresAt).getTime();
          setRemainingSeconds(
            Math.max(0, Math.floor((expiresAtMsRef.current - serverMs) / 1000))
          );
        }
      } catch {
        // silent retry
      }
    }, 10_000);
    return () => clearInterval(id);
  }, [waitingLobby, examId]);

  // Network online/offline listeners + auto-retry queue flush
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      flushPendingAnswers();
    };
    const onOffline = () => {
      setIsOnline(false);
      setSyncState("offline");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [flushPendingAnswers]);

  // Periodic retry flush + Live Server Heartbeat (picks up admin +5m or force-submit!)
  useEffect(() => {
    if (!started || finishedStatus) return;
    const id = setInterval(async () => {
      if (Object.keys(pendingAnswersRef.current).length > 0 && navigator.onLine) {
        await flushPendingAnswers();
        return;
      }
      try {
        const res = await fetch(`/api/exams/${examId}/attempt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "heartbeat" }),
        });
        if (!res.ok) return;
        const json = await res.json();
        if (json.serverNow) {
          clockOffsetRef.current = new Date(json.serverNow).getTime() - Date.now();
        }
        if (json.expiresAt) {
          const nextExp = new Date(json.expiresAt).getTime();
          if (nextExp - expiresAtMsRef.current > 30_000) {
            setTimerToast("Admin granted you extra time! Your timer has been extended.");
            setTimeout(() => setTimerToast(null), 5000);
          }
          expiresAtMsRef.current = nextExp;
        }
        if (typeof json.tabSwitchCount === "number") {
          setStrikes(json.tabSwitchCount);
        }
        if ("broadcastMessage" in json) {
          setBroadcastMessage(json.broadcastMessage ?? null);
        }
        if (json.status && json.status !== "IN_PROGRESS") {
          finishedRef.current = true;
          activeRef.current = false;
          setFinishedStatus(json.status);
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
        }
      } catch {
        // silent offline tolerance
      }
    }, 15_000);
    return () => clearInterval(id);
  }, [started, finishedStatus, examId, flushPendingAnswers]);

  // Countdown timer synced to server clock + gentle 5m / 1m alerts
  useEffect(() => {
    if (!started || finishedStatus) return;
    const timer = setInterval(() => {
      const nowServer = Date.now() + clockOffsetRef.current;
      const secs = Math.max(0, Math.floor((expiresAtMsRef.current - nowServer) / 1000));
      setRemainingSeconds(secs);

      if (secs <= 300 && secs > 290 && !warned5MinRef.current) {
        warned5MinRef.current = true;
        setTimerToast("5 minutes remaining — review your unanswered questions.");
        if (soundEnabled) playChime(660, 200);
        setTimeout(() => setTimerToast(null), 5000);
      }
      if (secs <= 60 && secs > 50 && !warned1MinRef.current) {
        warned1MinRef.current = true;
        setTimerToast("Final 1 minute remaining! Exam will auto-submit at 00:00.");
        if (soundEnabled) playChime(880, 300);
        setTimeout(() => setTimerToast(null), 6000);
      }
      if (secs <= 0 && !finishedRef.current) {
        submitExam("TIME_UP");
      }
    }, 500);
    return () => clearInterval(timer);
  }, [started, finishedStatus, soundEnabled, submitExam]);

  const selectAnswer = useCallback(
    async (questionId: string, option: OptionKey | null) => {
      setAnswers((prev) => ({ ...prev, [questionId]: option }));
      pendingAnswersRef.current[questionId] = option;
      setPendingQueueCount(Object.keys(pendingAnswersRef.current).length);
      try {
        if (data?.attempt.id) {
          localStorage.setItem(
            `exam_queue_${data.attempt.id}`,
            JSON.stringify(pendingAnswersRef.current)
          );
        }
      } catch {
        // ignore
      }
      await flushPendingAnswers();
    },
    [data?.attempt.id, flushPendingAnswers]
  );

  const toggleReview = useCallback(
    async (questionId: string) => {
      const nextMarked = !markedRef.current.has(questionId);
      setMarked((prev) => {
        const copy = new Set(prev);
        if (nextMarked) copy.add(questionId);
        else copy.delete(questionId);
        return copy;
      });
      fetch(`/api/exams/${examId}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_review", questionId, marked: nextMarked }),
      }).catch(() => {});
    },
    [examId]
  );

  // STRICT ANTI-CHEAT + GRACE WINDOW + KEYBOARD SHORTCUTS
  useEffect(() => {
    if (!started || finishedStatus || !data) return;
    activeRef.current = true;

    const handleVisibility = () => {
      if (document.hidden) {
        triggerGraceOrViolation("TAB_SWITCH", "You switched away from the exam tab");
      } else {
        cancelGracePeriod();
      }
    };

    const handleBlur = () => {
      triggerGraceOrViolation("WINDOW_BLUR", "Exam window lost focus (other app / notification)");
    };

    const handleFocus = () => {
      if (!document.hidden && (!fsSupported || document.fullscreenElement)) {
        cancelGracePeriod();
      }
    };

    const handleFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs && activeRef.current && !finishedRef.current) {
        triggerGraceOrViolation("FULLSCREEN_EXIT", "You exited fullscreen mode");
      } else if (fs && !document.hidden) {
        cancelGracePeriod();
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      reportViolation("CONTEXT_MENU", "Right-click menu blocked", false);
    };

    const handleCopyCutPaste = (e: ClipboardEvent) => {
      // Allow paste/copy inside student's own scratchpad textarea
      const target = e.target as HTMLElement | null;
      if (target?.tagName === "TEXTAREA") return;
      e.preventDefault();
      reportViolation("COPY_PASTE", `Clipboard ${e.type} blocked`, false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target?.tagName === "TEXTAREA" || target?.tagName === "INPUT";
      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;

      const blockedCombo =
        e.key === "F12" ||
        e.key === "PrintScreen" ||
        (ctrl &&
          ["c", "v", "x", "u", "s", "p", "a", "f", "t", "n", "w", "l", "k"].includes(key)) ||
        (ctrl && e.shiftKey && ["i", "j", "c", "k", "s"].includes(key));

      if (blockedCombo && !(inInput && ["c", "v", "x", "a"].includes(key))) {
        e.preventDefault();
        e.stopPropagation();
        reportViolation(
          "SHORTCUT_BLOCKED",
          `Blocked keyboard shortcut (${e.ctrlKey ? "Ctrl+" : ""}${e.shiftKey ? "Shift+" : ""}${e.key})`,
          e.key === "F12" || (ctrl && e.shiftKey && ["i", "j", "c"].includes(key))
        );
        return;
      }

      // Keyboard navigation & quick answer shortcuts (disabled when typing in scratchpad)
      if (inInput || ctrl || e.altKey || confirmSubmitOpen || warningModal) return;
      const currentQ = data.questions[currentIndex];
      if (!currentQ) return;
      const optOrder = data.optionOrders?.[currentQ.id] ?? DISPLAY_LABELS;

      if (["a", "b", "c", "d"].includes(key)) {
        const idx = "abcd".indexOf(key);
        const canonical = optOrder[idx];
        if (canonical) selectAnswer(currentQ.id, canonical);
      } else if (["1", "2", "3", "4"].includes(key)) {
        const canonical = optOrder[Number(key) - 1];
        if (canonical) selectAnswer(currentQ.id, canonical);
      } else if (e.key === "ArrowRight" || key === "n") {
        setCurrentIndex((i) => Math.min(data.questions.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" || key === "p") {
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (key === "m") {
        toggleReview(currentQ.id);
      } else if (key === "c") {
        selectAnswer(currentQ.id, null);
      }
    };

    const handleResize = () => {
      if (!activeRef.current || finishedRef.current) return;
      if (window.innerWidth < screen.availWidth * 0.72 && window.innerHeight > 300) {
        reportViolation(
          "SPLIT_SCREEN",
          "Browser window narrowed (possible split-screen AI/Google search detected)",
          false
        );
      }
      const widthGap = window.outerWidth - window.innerWidth;
      const heightGap = window.outerHeight - window.innerHeight;
      if (widthGap > 240 || heightGap > 240) {
        reportViolation(
          "DEVTOOLS_DETECTED",
          "Possible browser developer tools panel detected",
          true
        );
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (activeRef.current && !finishedRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("copy", handleCopyCutPaste);
    document.addEventListener("cut", handleCopyCutPaste);
    document.addEventListener("paste", handleCopyCutPaste);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleResize);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      activeRef.current = false;
      cancelGracePeriod();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("copy", handleCopyCutPaste);
      document.removeEventListener("cut", handleCopyCutPaste);
      document.removeEventListener("paste", handleCopyCutPaste);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [
    started,
    finishedStatus,
    data,
    currentIndex,
    confirmSubmitOpen,
    warningModal,
    fsSupported,
    reportViolation,
    triggerGraceOrViolation,
    cancelGracePeriod,
    selectAnswer,
    toggleReview,
  ]);

  const enterFullscreenAndStart = async () => {
    try {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } catch {
      setIsFullscreen(false);
    }
    setStarted(true);
  };

  const reenterFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } catch {
      // ignore
    }
    cancelGracePeriod();
    setWarningModal(null);
  };

  const totalQuestions = data?.questions.length ?? 0;
  const answeredCount = useMemo(
    () => Object.values(answers).filter(Boolean).length,
    [answers]
  );
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);
  const firstUnansweredIndex = useMemo(() => {
    if (!data) return -1;
    return data.questions.findIndex((q) => !answers[q.id]);
  }, [data, answers]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1221] text-white">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-400" />
        Preparing secure proctored exam arena...
      </div>
    );
  }

  if (waitingLobby) {
    return (
      <div className="min-h-screen bg-[#060B18] flex items-center justify-center p-4 text-white">
        <div className="w-full max-w-xl rounded-3xl border border-emerald-400/30 bg-slate-900/90 p-8 text-center shadow-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-extrabold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Seat Confirmed • Waiting Lobby
          </span>
          <p className="mt-3 font-mono text-xs text-slate-400">{waitingLobby.regNo}</p>
          <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">
            {waitingLobby.exam.title}
          </h1>
          <p className="mt-2 text-xs text-slate-300">
            Scheduled: {formatDateTime(waitingLobby.exam.examDate)} •{" "}
            {waitingLobby.exam.durationMinutes} min • Topper Prize:{" "}
            <strong className="text-amber-300">
              {formatINR(waitingLobby.exam.prizeAmount)}
            </strong>
          </p>

          <div className="my-7 flex justify-center">
            <CountdownTimer targetIso={waitingLobby.exam.examDate} variant="blocks" tone="emerald" />
          </div>

          <p className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-slate-300">
            Stay on this page — it checks automatically every 10 seconds and unlocks your exam
            the instant the admin sets it <strong>LIVE</strong>.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/practice"
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              Try 3-Question Practice
            </Link>
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/20 px-5 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F8FC] p-6 text-center">
        <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <Lock className="mx-auto h-12 w-12 text-rose-500" />
          <h1 className="mt-4 text-xl font-extrabold text-[#0B1221]">Access Restricted</h1>
          <p className="mt-2 text-sm text-slate-600">{error ?? "Unable to load exam."}</p>
          <Link
            href="/dashboard"
            className="mt-6 inline-block rounded-xl bg-[#2B4EFF] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#1E38CC]"
          >
            Back to Student Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // FINISHED / SUBMITTED SCREEN
  if (finishedStatus) {
    const trackedTimes = Object.entries(questionTimes).filter(([, s]) => s > 0);
    const slowest = trackedTimes.sort((a, b) => b[1] - a[1])[0];
    const slowestNum = slowest
      ? data.questions.findIndex((q) => q.id === slowest[0]) + 1
      : null;

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FC] p-6">
        <div className="max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg">
          {finishedStatus === "AUTO_SUBMITTED_CHEAT" ? (
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <ShieldAlert className="h-9 w-9" />
            </div>
          ) : (
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>
          )}

          <h1 className="mt-5 text-2xl font-extrabold text-[#0B1221]">
            {finishedStatus === "AUTO_SUBMITTED_CHEAT"
              ? "Exam Auto-Submitted (Violation Limit Reached)"
              : finishedStatus === "AUTO_SUBMITTED_TIME"
                ? "Time's Up — Exam Auto-Submitted"
                : "Exam Submitted Successfully!"}
          </h1>

          <p className="mt-2 text-sm text-slate-600">
            {finishedStatus === "AUTO_SUBMITTED_CHEAT"
              ? "Multiple anti-cheat violations were logged and recorded for admin review. Your saved answers were submitted automatically."
              : `Your answers for ${data.exam.title} have been securely recorded. Once the admin publishes results, your rank, score, downloadable certificate, and full answer key will appear on your dashboard.`}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-emerald-700 font-semibold">Answered</p>
              <p className="mt-0.5 text-lg font-extrabold text-emerald-800">{answeredCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-500 font-semibold">Unanswered</p>
              <p className="mt-0.5 text-lg font-extrabold text-slate-700">{unansweredCount}</p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="text-amber-700 font-semibold">Marked</p>
              <p className="mt-0.5 text-lg font-extrabold text-amber-800">{marked.size}</p>
            </div>
          </div>

          {slowest && slowestNum && slowestNum > 0 && (
            <p className="mt-3 text-[11px] text-slate-500">
              Longest time spent: <strong>Q{slowestNum}</strong> ({formatTimeTaken(slowest[1])})
            </p>
          )}

          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
            Reg. No.:{" "}
            <strong className="font-mono text-[#2B4EFF]">{data.attempt.regNo}</strong> • Status:{" "}
            <strong className="font-mono">{finishedStatus}</strong>
          </div>

          <Link
            href="/dashboard"
            className="mt-6 inline-block rounded-xl bg-[#2B4EFF] px-6 py-3 text-sm font-bold text-white hover:bg-[#1E38CC]"
          >
            Return to Student Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // PRE-EXAM PRE-FLIGHT SYSTEM CHECK & BRIEFING
  if (!started) {
    return (
      <div className="min-h-screen bg-[#0B1221] p-4 text-white sm:p-8">
        <div className="mx-auto max-w-3xl rounded-3xl border border-white/15 bg-slate-900/90 p-6 shadow-2xl sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-300">
              <ShieldAlert className="h-3.5 w-3.5" /> Strict Proctored Exam Arena
            </span>
            <span className="font-mono text-xs text-slate-400">{data.attempt.regNo}</span>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">{data.exam.title}</h1>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-slate-400">Questions</p>
              <p className="mt-0.5 text-lg font-extrabold">{data.questions.length}</p>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-slate-400">Duration</p>
              <p className="mt-0.5 text-lg font-extrabold">{data.exam.durationMinutes} min</p>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <p className="text-slate-400">Max Strikes</p>
              <p className="mt-0.5 text-lg font-extrabold text-rose-400">
                {data.exam.maxTabSwitches}
              </p>
            </div>
            <div className="rounded-xl bg-amber-500/15 p-3">
              <p className="text-amber-300">Topper Prize</p>
              <p className="mt-0.5 flex items-center gap-1 text-lg font-extrabold text-amber-400">
                <Trophy className="h-4 w-4" />
                {formatINR(data.exam.prizeAmount)}
              </p>
            </div>
          </div>

          {/* Pre-flight System Check */}
          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2.5">
              <Wifi className="h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <p className="font-bold text-emerald-200">Connection Ready</p>
                <p className="text-[11px] text-slate-300">
                  {pingMs !== null ? `${pingMs}ms latency` : "Online"} • Offline backup ON
                </p>
              </div>
            </div>
            <div
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${
                fsSupported
                  ? "border-emerald-400/25 bg-emerald-500/10"
                  : "border-amber-400/25 bg-amber-500/10"
              }`}
            >
              <Maximize2
                className={`h-4 w-4 shrink-0 ${fsSupported ? "text-emerald-400" : "text-amber-400"}`}
              />
              <div>
                <p className="font-bold text-white">
                  {fsSupported ? "Fullscreen Supported" : "Fullscreen Limited"}
                </p>
                <p className="text-[11px] text-slate-300">4s grace period on blur</p>
              </div>
            </div>
            <div
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${
                screenOk
                  ? "border-emerald-400/25 bg-emerald-500/10"
                  : "border-amber-400/25 bg-amber-500/10"
              }`}
            >
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${screenOk ? "text-emerald-400" : "text-amber-400"}`}
              />
              <div>
                <p className="font-bold text-white">
                  {screenOk ? "Screen Layout Good" : "Small Screen Detected"}
                </p>
                <p className="text-[11px] text-slate-300">Built-in Calc & Scratchpad</p>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Anti-Cheat Rules & Features
            </p>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-200">
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 font-mono font-bold text-amber-400">1.</span>
                <span>
                  {data.exam.negativeMarks > 0
                    ? `Negative marking applies: −${data.exam.negativeMarks} mark(s) deducted for each incorrect answer.`
                    : "No negative marking in this exam — attempt all questions confidently."}
                </span>
              </li>
              {data.exam.instructions
                .filter((rule) => !/negative\s+mark/i.test(rule))
                .map((rule, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="mt-0.5 font-mono font-bold text-amber-400">{i + 2}.</span>
                    {rule}
                  </li>
                ))}
              <li className="flex items-start gap-2.5 text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                Tip: Use keyboard shortcuts (<strong>A–D</strong> or <strong>1–4</strong> to pick,{" "}
                <strong>←/→</strong> to navigate, <strong>M</strong> to mark) and the built-in
                Calculator/Scratchpad so you never need to leave this tab!
              </li>
              <li className="flex items-start gap-2.5 text-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                Accidental notification popups get a <strong>{GRACE_SECONDS}-second grace window</strong>{" "}
                to return. Staying away logs a strike and auto-submits at{" "}
                {data.exam.maxTabSwitches}/{data.exam.maxTabSwitches}.
              </li>
            </ul>
          </div>

          <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-white/15 bg-white/5 p-4 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={pledgeChecked}
              onChange={(e) => setPledgeChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#2B4EFF]"
            />
            <span>
              I pledge that I have closed all other tabs, AI tools, and search engines. I agree to
              strict fullscreen monitoring, watermarked session display, and automatic submission
              at {data.exam.maxTabSwitches} strikes.
            </span>
          </label>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
            >
              Cancel &amp; Go Back
            </Link>
            <button
              type="button"
              disabled={!pledgeChecked}
              onClick={enterFullscreenAndStart}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-6 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-[#1E38CC] disabled:opacity-40"
            >
              <Maximize2 className="h-4 w-4" />
              Enter Fullscreen &amp; Start Timed Exam
            </button>
          </div>
        </div>
      </div>
    );
  }

  // LIVE PROCTORED EXAM UI
  const currentQ = data.questions[currentIndex];
  const optOrder = data.optionOrders?.[currentQ.id] ?? DISPLAY_LABELS;
  const urgent = remainingSeconds <= 120;
  const qTextSize =
    fontScale === 0 ? "text-base" : fontScale === 2 ? "text-2xl leading-snug" : "text-lg sm:text-xl";

  return (
    <div
      className={`exam-lockdown relative min-h-screen flex flex-col transition-colors ${
        darkMode ? "bg-slate-950 text-slate-100" : "bg-[#F4F6FB] text-[#0B1221]"
      }`}
    >
      <div className="exam-print-block p-10 text-center font-bold text-rose-700">
        Printing exam questions is strictly prohibited.
      </div>

      {/* Subtle Dynamic Student Watermark */}
      <ExamWatermark
        regNo={data.attempt.regNo}
        studentName={data.studentName ?? "Student"}
        darkMode={darkMode}
      />

      {/* Sticky Proctoring Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1221] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold">{data.exam.title}</p>
            <p className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="font-mono">{data.attempt.regNo}</span>
              <span>•</span>
              {syncState === "offline" || !isOnline ? (
                <span className="inline-flex items-center gap-1 font-bold text-rose-400">
                  <WifiOff className="h-3 w-3" />
                  Offline — {pendingQueueCount} Saved Locally
                </span>
              ) : syncState === "syncing" ? (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Loader2 className="h-3 w-3 animate-spin" /> Syncing...
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Wifi className="h-3 w-3" /> All Saved
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Live EN | हिंदी Bilingual Toggle */}
            {hasBilingualQuestions && (
              <div
                className="inline-flex items-center rounded-xl border border-amber-400/40 bg-white/10 p-0.5"
                title="Switch Question Language (English / Hindi)"
              >
                <Languages className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-amber-300" />
                <button
                  type="button"
                  onClick={() => toggleExamLang("en")}
                  className={`rounded-lg px-2 py-1 text-[11px] font-extrabold transition ${
                    examLang === "en"
                      ? "bg-white text-[#0B1221]"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => toggleExamLang("hi")}
                  className={`rounded-lg px-2 py-1 text-[11px] font-extrabold transition ${
                    examLang === "hi"
                      ? "bg-amber-400 text-[#0B1221]"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  हिंदी
                </button>
              </div>
            )}

            {/* Font size toggle */}
            <div className="hidden items-center rounded-xl border border-white/15 bg-white/5 p-0.5 sm:flex">
              {(["A-", "A", "A+"] as const).map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setFontScale(idx as 0 | 1 | 2)}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                    fontScale === idx ? "bg-white text-[#0B1221]" : "text-slate-300 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-200 hover:bg-white/10"
              title="Toggle Dark/Light Reading Mode"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-200 hover:bg-white/10"
              title={soundEnabled ? "Mute timer chimes" : "Enable timer chimes"}
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 text-rose-400" />}
            </button>

            <button
              type="button"
              onClick={() => setToolsOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                toolsOpen
                  ? "border-indigo-400 bg-[#2B4EFF] text-white"
                  : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
              }`}
              title="Open Calculator & Rough Scratchpad"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Tools</span>
            </button>

            {/* Strike Counter */}
            <div
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
                strikes > 0
                  ? "border-rose-400/50 bg-rose-500/20 text-rose-200"
                  : "border-white/15 bg-white/10 text-slate-200"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {strikes}/{data.exam.maxTabSwitches}
            </div>

            {/* Live Server-Synced Timer */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm font-extrabold ${
                urgent
                  ? "bg-rose-600 text-white animate-pulse"
                  : "bg-amber-400 text-[#0B1221]"
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatDuration(remainingSeconds)}
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Send className="h-3.5 w-3.5" />
              Submit
            </button>
          </div>
        </div>
      </header>

      {/* Live Admin Broadcast Banner */}
      {broadcastMessage && (
        <div className="relative z-30 flex items-center justify-center gap-2 bg-amber-400 px-4 py-2 text-center text-xs font-extrabold text-[#0B1221]">
          <Megaphone className="h-4 w-4 shrink-0" />
          <span>Admin Notice: {broadcastMessage}</span>
        </div>
      )}

      {/* Timer / Admin Extra Time Toast */}
      {timerToast && (
        <div className="relative z-30 bg-indigo-600 px-4 py-2 text-center text-xs font-bold text-white">
          {timerToast}
        </div>
      )}

      {!isFullscreen && (
        <div className="relative z-30 bg-amber-500 px-4 py-1.5 text-center text-xs font-bold text-[#0B1221]">
          Stay in Fullscreen Mode during the exam to avoid strikes.{" "}
          <button
            type="button"
            onClick={reenterFullscreen}
            className="ml-2 rounded-lg bg-[#0B1221] px-2.5 py-0.5 text-[11px] font-bold text-white"
          >
            Re-enter Fullscreen
          </button>
        </div>
      )}

      {/* Main Split Content */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 pb-24 sm:px-6 lg:grid-cols-12 lg:pb-6">
        {/* Left: Question Card */}
        <div className="lg:col-span-8 flex flex-col">
          <div
            className={`flex-1 rounded-3xl border p-6 shadow-sm sm:p-8 ${
              darkMode
                ? "border-slate-800 bg-slate-900/95"
                : "border-slate-200 bg-white/95"
            }`}
          >
            <div
              className={`flex flex-wrap items-center justify-between gap-2 border-b pb-4 ${
                darkMode ? "border-slate-800" : "border-slate-100"
              }`}
            >
              <span className="rounded-lg bg-indigo-50 px-3 py-1 font-mono text-xs font-extrabold text-[#2B4EFF]">
                Question {currentIndex + 1} of {data.questions.length}
              </span>
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                  +{currentQ.marks} Marks
                </span>
                {data.exam.negativeMarks > 0 && (
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-rose-700">
                    −{data.exam.negativeMarks} Wrong
                  </span>
                )}
              </div>
            </div>

            <div className={`mt-6 font-bold leading-relaxed ${qTextSize}`}>
              {examLang === "hi" && !currentQ.textHi && hasBilingualQuestions && (
                <span className="mb-2 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                  Hindi translation not added for this question — showing English
                </span>
              )}
              {renderFormattedText(
                examLang === "hi" && currentQ.textHi ? currentQ.textHi : currentQ.text,
                darkMode
              )}
            </div>

            {currentQ.imageUrl && (
              <div
                className={`mt-4 inline-block max-w-full rounded-2xl border p-2.5 ${
                  darkMode ? "border-slate-700 bg-slate-800" : "border-slate-200 bg-slate-50"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentQ.imageUrl}
                  alt={`Diagram for Question ${currentIndex + 1}`}
                  className="max-h-72 max-w-full rounded-xl object-contain"
                />
              </div>
            )}

            <div className="mt-6 space-y-3">
              {optOrder.map((canonicalKey, displayIdx) => {
                const displayLabel = DISPLAY_LABELS[displayIdx];
                const selected = answers[currentQ.id] === canonicalKey;
                return (
                  <button
                    key={canonicalKey}
                    type="button"
                    onClick={() => selectAnswer(currentQ.id, canonicalKey)}
                    className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
                      selected
                        ? darkMode
                          ? "border-[#2B4EFF] bg-[#2B4EFF]/20 ring-2 ring-[#2B4EFF]/40"
                          : "border-[#2B4EFF] bg-indigo-50/80 ring-2 ring-[#2B4EFF]/20"
                        : darkMode
                          ? "border-slate-700 bg-slate-800/70 hover:border-slate-500"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-extrabold ${
                        selected
                          ? "bg-[#2B4EFF] text-white"
                          : darkMode
                            ? "bg-slate-700 text-slate-200"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {displayLabel}
                    </span>
                    <span
                      className={`font-semibold ${
                        fontScale === 2 ? "text-base" : "text-sm"
                      }`}
                    >
                      {renderFormattedText(
                        examLang === "hi" && currentQ.optionsHi?.[canonicalKey]
                          ? currentQ.optionsHi[canonicalKey]!
                          : currentQ.options[canonicalKey],
                        darkMode
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              className={`mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-5 ${
                darkMode ? "border-slate-800" : "border-slate-100"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleReview(currentQ.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                    marked.has(currentQ.id)
                      ? "border-amber-400 bg-amber-50 text-amber-800"
                      : darkMode
                        ? "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {marked.has(currentQ.id) ? "Marked for Review" : "Mark for Review"}
                </button>
                <button
                  type="button"
                  onClick={() => selectAnswer(currentQ.id, null)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                    darkMode
                      ? "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
                      : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                  }`}
                >
                  Clear Choice
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className={`inline-flex items-center gap-1 rounded-xl border px-4 py-2 text-xs font-bold disabled:opacity-40 ${
                    darkMode
                      ? "border-slate-700 bg-slate-800 text-white hover:bg-slate-700"
                      : "border-slate-300 bg-white text-[#0B1221] hover:bg-slate-50"
                  }`}
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </button>
                <button
                  type="button"
                  disabled={currentIndex === data.questions.length - 1}
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(data.questions.length - 1, i + 1))
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-[#2B4EFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-40"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Toggleable Keyboard Shortcuts Strip */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500">
            <button
              type="button"
              onClick={() => setShowShortcuts((v) => !v)}
              className="inline-flex items-center gap-1 font-semibold hover:text-[#2B4EFF]"
            >
              <Keyboard className="h-3.5 w-3.5" />
              {showShortcuts ? "Hide shortcuts" : "Keyboard shortcuts"}
            </button>
            {showShortcuts && (
              <span className="font-mono text-[10px]">
                A–D / 1–4 Select • ←/→ Navigate • M Mark • C Clear
              </span>
            )}
          </div>
        </div>

        {/* Right: NTA/JEE-Style Question Navigator Palette */}
        <aside className="lg:col-span-4 space-y-4">
          <div
            className={`rounded-3xl border p-5 shadow-sm ${
              darkMode ? "border-slate-800 bg-slate-900/95" : "border-slate-200 bg-white/95"
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Question Navigator</h3>
              <span className="font-mono text-xs font-bold text-emerald-600">
                {answeredCount}/{totalQuestions}
              </span>
            </div>

            {/* Filter Chips */}
            <div className="mt-3 grid grid-cols-3 gap-1.5 text-[10px] font-bold">
              {(
                [
                  ["all", `All (${totalQuestions})`],
                  ["unanswered", `Left (${unansweredCount})`],
                  ["marked", `Marked (${marked.size})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPaletteFilter(id)}
                  className={`rounded-lg py-1.5 transition ${
                    paletteFilter === id
                      ? "bg-[#2B4EFF] text-white"
                      : darkMode
                        ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-5 gap-2">
              {data.questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = Boolean(answers[q.id]);
                const isMarked = marked.has(q.id);
                const isVisited = visited.has(q.id);

                if (paletteFilter === "unanswered" && isAnswered) return null;
                if (paletteFilter === "marked" && !isMarked) return null;

                // NTA-style 5-state color coding
                let cls = darkMode
                  ? "border-slate-700 bg-slate-800 text-slate-400"
                  : "border-slate-200 bg-slate-50 text-slate-500";
                if (isAnswered && isMarked) {
                  cls = "border-indigo-400 bg-indigo-100 text-indigo-900 relative";
                } else if (isMarked) {
                  cls = "border-amber-400 bg-amber-100 text-amber-900";
                } else if (isAnswered) {
                  cls = "border-emerald-400 bg-emerald-100 text-emerald-900";
                } else if (isVisited) {
                  cls = "border-rose-300 bg-rose-50 text-rose-700";
                }
                if (isCurrent) cls += " ring-2 ring-[#2B4EFF] ring-offset-1";

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-10 rounded-xl border font-mono text-xs font-bold transition ${cls}`}
                  >
                    {idx + 1}
                    {isAnswered && isMarked && (
                      <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-200/30 pt-4 text-[11px] text-slate-500">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-emerald-400 bg-emerald-200" />
                Answered
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-rose-300 bg-rose-100" />
                Not Answered
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-amber-400 bg-amber-200" />
                Marked Review
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-slate-300 bg-slate-100" />
                Not Visited
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <span className="relative h-3 w-3 rounded border border-indigo-400 bg-indigo-200">
                  <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                Answered &amp; Marked for Review
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmitOpen(true)}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Send className="h-3.5 w-3.5" /> Finish &amp; Submit Exam
            </button>
          </div>
        </aside>
      </main>

      {/* MOBILE STICKY BOTTOM ACTION BAR */}
      <div
        className={`fixed bottom-0 left-0 right-0 z-30 flex items-center justify-between gap-2 border-t px-3 py-2.5 backdrop-blur-md lg:hidden ${
          darkMode
            ? "border-slate-800 bg-slate-900/95 text-white"
            : "border-slate-200 bg-white/95 text-[#0B1221]"
        }`}
      >
        <button
          type="button"
          disabled={currentIndex === 0}
          onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" /> Prev
        </button>

        <button
          type="button"
          onClick={() => setMobilePaletteOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 font-mono text-xs font-extrabold text-[#0B1221]"
        >
          <LayoutGrid className="h-3.5 w-3.5 text-[#2B4EFF]" />
          Q{currentIndex + 1}/{totalQuestions}
        </button>

        <button
          type="button"
          disabled={currentIndex === data.questions.length - 1}
          onClick={() => setCurrentIndex((i) => Math.min(data.questions.length - 1, i + 1))}
          className="inline-flex items-center gap-1 rounded-xl bg-[#2B4EFF] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40"
        >
          Next <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* MOBILE SLIDE-UP PALETTE DRAWER */}
      {mobilePaletteOpen && (
        <div className="fixed inset-0 z-40 flex items-end bg-[#0B1221]/70 lg:hidden">
          <div
            className={`max-h-[75vh] w-full overflow-y-auto rounded-t-3xl p-5 shadow-2xl ${
              darkMode ? "bg-slate-900 text-white" : "bg-white text-[#0B1221]"
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold">
                Jump to Question ({answeredCount}/{totalQuestions} answered)
              </h3>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                className="rounded-xl bg-slate-100 p-1.5 text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {data.questions.map((q, idx) => {
                const isAnswered = Boolean(answers[q.id]);
                const isMarked = marked.has(q.id);
                const isCurrent = idx === currentIndex;
                let cls = "border-slate-200 bg-slate-50 text-slate-600";
                if (isMarked) cls = "border-amber-400 bg-amber-100 text-amber-900";
                else if (isAnswered) cls = "border-emerald-400 bg-emerald-100 text-emerald-900";
                if (isCurrent) cls += " ring-2 ring-[#2B4EFF]";
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setMobilePaletteOpen(false);
                    }}
                    className={`h-10 rounded-xl border font-mono text-xs font-bold ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* BUILT-IN SCRATCHPAD & SAFE CALCULATOR */}
      <ScratchpadCalcDrawer
        examId={examId}
        open={toolsOpen}
        darkMode={darkMode}
        onClose={() => setToolsOpen(false)}
      />

      {/* 4-SECOND GRACE COUNTDOWN OVERLAY (Reduces False Strikes!) */}
      {graceAlert && !warningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-amber-950/90 p-6 text-white backdrop-blur-md">
          <div className="max-w-md rounded-3xl border-2 border-amber-400 bg-[#0B1221] p-8 text-center shadow-2xl">
            <Clock className="mx-auto h-12 w-12 text-amber-400 animate-pulse" />
            <h2 className="mt-3 text-xl font-extrabold text-amber-300">
              Return in {graceAlert.secondsLeft}s to Avoid a Strike!
            </h2>
            <p className="mt-2 text-xs text-slate-300">{graceAlert.reason}.</p>
            <button
              type="button"
              onClick={reenterFullscreen}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-[#0B1221] hover:bg-amber-300"
            >
              <Maximize2 className="h-4 w-4" />
              I&apos;m Back — Continue Exam
            </button>
          </div>
        </div>
      )}

      {/* STRICT ANTI-CHEAT WARNING OVERLAY */}
      {warningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-rose-950/95 p-6 text-white backdrop-blur-md">
          <div className="max-w-md rounded-3xl border-2 border-rose-400 bg-[#0B1221] p-8 text-center shadow-2xl">
            <ShieldAlert className="mx-auto h-14 w-14 text-rose-500 animate-pulse" />
            <h2 className="mt-4 text-xl font-extrabold text-rose-400">{warningModal.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-200">{warningModal.message}</p>
            <button
              type="button"
              onClick={reenterFullscreen}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white hover:bg-rose-700"
            >
              <Maximize2 className="h-4 w-4" />
              I Understand — Return to Fullscreen Exam
            </button>
          </div>
        </div>
      )}

      {/* ENHANCED CONFIRM SUBMIT MODAL */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-7 text-center text-[#0B1221] shadow-2xl">
            <h2 className="text-xl font-extrabold">Submit Your Exam?</h2>
            <p className="mt-1.5 text-xs text-slate-500">
              Review your summary carefully — once submitted, answers cannot be edited.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="font-semibold text-emerald-700">Answered</p>
                <p className="mt-0.5 text-xl font-extrabold text-emerald-800">{answeredCount}</p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                <p className="font-semibold text-rose-700">Unanswered</p>
                <p className="mt-0.5 text-xl font-extrabold text-rose-700">{unansweredCount}</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="font-semibold text-amber-700">Marked Review</p>
                <p className="mt-0.5 text-xl font-extrabold text-amber-800">{marked.size}</p>
              </div>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
                <p className="font-semibold text-indigo-700">Time Left</p>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-[#2B4EFF]">
                  {formatDuration(remainingSeconds)}
                </p>
              </div>
            </div>

            {pendingQueueCount > 0 && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
                {pendingQueueCount} local answer(s) will be uploaded automatically on submit.
              </p>
            )}

            {firstUnansweredIndex >= 0 && (
              <button
                type="button"
                onClick={() => {
                  setConfirmSubmitOpen(false);
                  setCurrentIndex(firstUnansweredIndex);
                }}
                className="mt-4 w-full rounded-xl border border-indigo-200 bg-indigo-50 py-2 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100"
              >
                Jump to First Unanswered (Q{firstUnansweredIndex + 1})
              </button>
            )}

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Continue Exam
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitExam("MANUAL")}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {submitting ? "Submitting..." : "Yes, Submit Now"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
