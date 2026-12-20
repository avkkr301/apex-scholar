import { ImageResponse } from "next/og";
import { SEO_CONFIG } from "@/lib/seo";

export const alt = SEO_CONFIG.defaultTitle;
export const size = {
  width: 1200,
  height: 630,
};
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
          background:
            "linear-gradient(135deg, #060B18 0%, #0B1430 55%, #16245A 100%)",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "60px",
                height: "60px",
                borderRadius: "16px",
                background: "linear-gradient(135deg, #2B4EFF 0%, #4F46E5 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "30px",
                fontWeight: 800,
              }}
            >
              A
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: "28px",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                }}
              >
                {SEO_CONFIG.siteName}
              </span>
              <span
                style={{
                  fontSize: "16px",
                  color: "#FBBF24",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                }}
              >
                Proctored Scholarship Exams
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "12px 24px",
              borderRadius: "999px",
              border: "2px solid rgba(251, 191, 36, 0.55)",
              backgroundColor: "rgba(251, 191, 36, 0.14)",
              color: "#FCD34D",
              fontSize: "22px",
              fontWeight: 800,
            }}
          >
            ₹10,000 Topper Prize
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              maxWidth: "980px",
            }}
          >
            Compete Fairly. Prove Your Rank. Win Cash Scholarships.
          </div>
          <div
            style={{
              fontSize: "26px",
              color: "#CBD5E1",
              lineHeight: 1.4,
              maxWidth: "920px",
            }}
          >
            Instant UPI registration, fullscreen anti-cheat MCQ testing, and
            permanent rank & answer-key analytics for college students.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "16px",
            fontSize: "19px",
            fontWeight: 700,
            color: "#E2E8F0",
          }}
        >
          <div
            style={{
              display: "flex",
              padding: "10px 20px",
              borderRadius: "12px",
              backgroundColor: "rgba(43, 78, 255, 0.25)",
              border: "1px solid rgba(99, 102, 241, 0.45)",
            }}
          >
            Instant UPI QR Verification
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 20px",
              borderRadius: "12px",
              backgroundColor: "rgba(16, 185, 129, 0.16)",
              border: "1px solid rgba(52, 211, 153, 0.35)",
            }}
          >
            Strict Anti-Cheat Proctoring
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 20px",
              borderRadius: "12px",
              backgroundColor: "rgba(255, 255, 255, 0.08)",
              border: "1px solid rgba(255, 255, 255, 0.18)",
            }}
          >
            Rank & Answer Keys
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
