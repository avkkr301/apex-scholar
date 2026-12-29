"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Loader2 } from "lucide-react";
import { LiveClassroom } from "@/components/live/LiveClassroom";
import type { LiveClass, UserRole } from "@/lib/types";

interface LoadedRoom {
  liveClass: LiveClass;
  viewer: {
    userId: string;
    name: string;
    college: string;
    role: UserRole;
    canHost: boolean;
  };
}

export default function LiveClassRoomPage() {
  const params = useParams<{ classId: string }>();
  const router = useRouter();
  const classId = params?.classId;

  const [data, setData] = useState<LoadedRoom | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!classId) return;
    let active = true;
    setLoading(true);
    setError(null);

    fetch(`/api/live-classes/${classId}`, { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(`/live/${classId}`)}`);
          return null;
        }
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.error ?? "Unable to load live class.");
        }
        return json as LoadedRoom;
      })
      .then((room) => {
        if (active && room) setData(room);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Network error.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [classId, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#060B18] text-white">
        <Loader2 className="h-7 w-7 animate-spin text-[#2B4EFF]" />
        <p className="text-sm font-semibold text-slate-300">Loading Live Classroom...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#060B18] px-4 text-center text-white">
        <div className="max-w-md rounded-3xl border border-rose-500/30 bg-rose-500/10 p-6">
          <AlertTriangle className="mx-auto h-8 w-8 text-rose-400" />
          <h1 className="mt-3 text-lg font-extrabold">Cannot Open Live Class</h1>
          <p className="mt-1.5 text-xs text-slate-300">{error ?? "Class not found."}</p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#2B4EFF] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#1E38CC]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <LiveClassroom initialClass={data.liveClass} viewer={data.viewer} />;
}
