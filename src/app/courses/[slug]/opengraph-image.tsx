import { ImageResponse } from "next/og";
import { getSupabaseAdmin } from "@/lib/supabase";
import { formatTime12h } from "@/lib/live-class-format";

export const runtime = "nodejs";
export const alt = "Apex Scholar Arena — Live Online Course";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function CourseOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug).trim().toLowerCase();

  let title = "Live Online Interactive Course";
  let code = "LIVE";
  let subject = "Guided Preparation";
  let startDate = "Enroll Now";
  let schedule = "Daily Live Sessions";
  let faculty = "Apex Scholar Faculty";

  try {
    const sb = getSupabaseAdmin();
    const { data: rows } = await sb
      .from("courses")
      .select("id, code, title, subject, start_date, daily_auto_start_enabled, daily_start_time, duration_minutes, teacher_id")
      .eq("visible_to_students", true);

    const course = (rows ?? []).find(
      (r) =>
        String(r.code ?? "").toLowerCase() === decoded ||
        String(r.id ?? "").toLowerCase() === decoded
    );
    if (course) {
      title = String(course.title ?? title);
      code = String(course.code ?? code);
      subject = String(course.subject ?? subject);
      if (course.start_date) {
        const d = new Date(String(course.start_date));
        if (!Number.isNaN(d.getTime())) {
          startDate = d.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Kolkata",
          });
        }
      }
      schedule = course.daily_auto_start_enabled
        ? `Daily ${formatTime12h(String(course.daily_start_time ?? "19:00"))} IST`
        : `${Number(course.duration_minutes ?? 60)} min Live`;
      if (course.teacher_id) {
        const { data: tRow } = await sb
          .from("profiles")
          .select("name")
          .eq("id", course.teacher_id)
          .maybeSingle();
        if (tRow?.name) faculty = String(tRow.name);
      }
    }
  } catch {
    // fallback cleanly
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 68px",
          background: "linear-gradient(135deg, #060B18 0%, #13214A 55%, #2B4EFF 100%)",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "26px", fontWeight: 800 }}>Apex Scholar Arena</span>
            <span style={{ fontSize: "14px", color: "#93C5FD", fontWeight: 700, letterSpacing: "0.12em" }}>
              {subject.toUpperCase()}
            </span>
          </div>
          <div
            style={{
              padding: "10px 22px",
              borderRadius: "999px",
              background: "#FBBF24",
              color: "#060B18",
              fontSize: "20px",
              fontWeight: 800,
            }}
          >
            {code}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "1040px" }}>
          <div style={{ fontSize: title.length > 44 ? "46px" : "56px", fontWeight: 800, lineHeight: 1.08 }}>
            {title}
          </div>
          <div style={{ display: "flex", gap: "18px" }}>
            {[
              { label: "FACULTY", value: faculty },
              { label: "STARTS", value: startDate },
              { label: "TIMINGS", value: schedule },
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "12px 22px",
                  borderRadius: "14px",
                  background: "rgba(255,255,255,0.1)",
                  border: "1px solid rgba(255,255,255,0.2)",
                }}
              >
                <span style={{ fontSize: "11px", color: "#93C5FD", fontWeight: 700 }}>{item.label}</span>
                <span style={{ fontSize: "22px", fontWeight: 800, marginTop: "2px" }}>{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255,255,255,0.18)",
            paddingTop: "22px",
            fontSize: "18px",
            color: "#CBD5E1",
          }}
        >
          <span>Live Interactive Classes • Mobile &amp; Laptop Ready • Replays &amp; Notes</span>
          <span style={{ color: "#FBBF24", fontWeight: 800 }}>apex-scholar.structurecrm.me</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
