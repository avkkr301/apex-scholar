import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "Apex Scholar Arena — Proctored Online Mock Exams & Rank Analytics";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #060B18 0%, #0F1C40 55%, #1E38CC 100%)",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "60px",
                height: "60px",
                borderRadius: "16px",
                background: "linear-gradient(135deg, #2B4EFF, #6366F1)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "28px",
                fontWeight: 800,
              }}
            >
              A
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "28px", fontWeight: 800, letterSpacing: "-0.02em" }}>
                Apex Scholar Arena
              </span>
              <span style={{ fontSize: "14px", color: "#93C5FD", fontWeight: 700, letterSpacing: "0.14em" }}>
                PROCTORED EXAMS &amp; ANALYTICS
              </span>
            </div>
          </div>
          <div
            style={{
              padding: "10px 22px",
              borderRadius: "999px",
              background: "rgba(16, 185, 129, 0.2)",
              border: "1px solid rgba(52, 211, 153, 0.5)",
              color: "#6EE7B7",
              fontSize: "18px",
              fontWeight: 700,
            }}
          >
            All-India Online CBT Platform
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "960px" }}>
          <div style={{ fontSize: "58px", fontWeight: 800, lineHeight: 1.08, letterSpacing: "-0.03em" }}>
            Practice Smarter. Measure Your Rank. Master Every Exam.
          </div>
          <div style={{ fontSize: "24px", color: "#CBD5E1", lineHeight: 1.4 }}>
            Timed CBT assessments for college students &amp; competitive aspirants with instant
            rankings, full answer solutions &amp; verified merit certificates.
          </div>
        </div>

        <div style={{ display: "flex", gap: "24px" }}>
          {["Real CBT Interface", "Instant Rank & Solutions", "Verified Certificates", "100% Fair Proctoring"].map(
            (badge) => (
              <div
                key={badge}
                style={{
                  padding: "12px 22px",
                  borderRadius: "14px",
                  background: "rgba(255,255,255,0.09)",
                  border: "1px solid rgba(255,255,255,0.18)",
                  fontSize: "18px",
                  fontWeight: 700,
                  color: "#E2E8F0",
                }}
              >
                {badge}
              </div>
            )
          )}
        </div>
      </div>
    ),
    { ...size }
  );
}
