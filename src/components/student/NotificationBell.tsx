"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  Bell,
  CheckCheck,
  CheckCircle2,
  MessageSquareText,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";

interface StudentNotification {
  id: string;
  type: "approved" | "rejected" | "result" | "reply";
  title: string;
  body: string;
  href: string;
  timestamp: string;
}

export function NotificationBell({ userId }: { userId: string }) {
  const storageKey = `apex_notif_read_ids_${userId}`;
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<StudentNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setReadIds(new Set(parsed.map(String)));
      }
    } catch {
      // ignore
    }
  }, [storageKey]);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/student/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.notifications ?? []);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const id = setInterval(fetchNotifications, 60_000);
    return () => clearInterval(id);
  }, [fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const persistRead = (next: Set<string>) => {
    setReadIds(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(next).slice(-100)));
    } catch {
      // ignore
    }
  };

  const markRead = (id: string) => {
    if (readIds.has(id)) return;
    const next = new Set(readIds);
    next.add(id);
    persistRead(next);
  };

  const markAllRead = () => {
    const next = new Set(readIds);
    for (const item of items) next.add(item.id);
    persistRead(next);
  };

  const unreadCount = items.filter((n) => !readIds.has(n.id)).length;

  const getIcon = (type: StudentNotification["type"]) => {
    switch (type) {
      case "approved":
        return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />;
      case "rejected":
        return <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />;
      case "result":
        return <Award className="h-4 w-4 shrink-0 text-amber-600" />;
      case "reply":
        return <MessageSquareText className="h-4 w-4 shrink-0 text-[#2B4EFF]" />;
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) fetchNotifications();
        }}
        aria-label="Notifications"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white shadow-sm">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
            <p className="text-xs font-extrabold text-[#0B1221]">
              Notifications {unreadCount > 0 && `(${unreadCount} new)`}
            </p>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2B4EFF] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                All caught up! Seat confirmations, result alerts &amp; admin replies will appear here.
              </div>
            ) : (
              items.map((item) => {
                const unread = !readIds.has(item.id);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => {
                      markRead(item.id);
                      setOpen(false);
                    }}
                    className={`flex items-start gap-3 px-4 py-3 transition hover:bg-slate-50 ${
                      unread ? "bg-indigo-50/40" : "bg-white"
                    }`}
                  >
                    <div className="mt-0.5">{getIcon(item.type)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-extrabold text-[#0B1221]">
                          {item.title}
                        </p>
                        {unread && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#2B4EFF]" />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                        {item.body}
                      </p>
                      <p className="mt-1 text-[10px] font-medium text-slate-400">
                        {formatDateTime(item.timestamp)}
                      </p>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
