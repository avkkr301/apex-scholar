import { ImageResponse } from "next/og";
import { listExams } from "@/lib/repo";
import { formatDateTime } from "@/lib/format";

export const runtime = "nodejs";
export const alt = "Apex Scholar Arena — Online Proctored Mock Exam";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ExamOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug).trim().toLowerCase();

  let title = "Online Proctored Mock Exam";
  let code = "EXAM";
  let category = "Competitive Assessment";
  let dateText = "Registrations Open";
  let durationText = "Timed CBT";
  let patternText = "All-India Rank";
  let negativeText = "Fair Proctored";

  try {
    const exams = await listExams();
    const exam = exams.find(
      (e) =>
        e.visibleOnLanding &&
        e.status !== "ARCHIVED" &&
        (e.code.toLowerCase() === decoded || e.id.toLowerCase() === decoded)
    );
    if (exam) {
      title = exam.title;
      code = exam.code;
      category = exam.category;
      dateText = formatDateTime(exam.examDate);
      durationText = `${exam.durationMinutes} Minutes`;
      patternText =
        exam.plannedQuestions && exam.plannedQuestions > 0
          ? `${exam.plannedQuestions} MCQs${exam.plannedMarks && exam.plannedMarks > 0 ? ` • ${exam.plannedMarks} Marks` : ""}`
          : exam.plannedMarks && exam.plannedMarks > 0
            ? `${exam.plannedMarks} Marks`
            : "Pattern TBA";
      negativeText = exam.negativeMarks > 0 ? `−${exam.negativeMarks} Neg. Marks` : "No Neg. Marks";
    }
  } catch {
    // Fallback cleanly to generic branded card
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
          background: "linear-gradient(135deg, #060B18 0%, #0F1D44 58%, #2B4EFF 100%)",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "54px",
                height: "54px",
                borderRadius: "14px",
                background: "rgba(255,255,255,0.16)",
                border: "1px solid rgba(255,255,255,0.28)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "26px",
                fontWeight: 800,
              }}
            >
              A
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "24px", fontWeight: 800 }}>Apex Scholar Arena</span>
              <span style={{ fontSize: "13px", color: "#93C5FD", fontWeight: 700, letterSpacing: "0.14em" }}>
                {category.toUpperCase()}
              </span>
            </div>
          </div>

          <div
            style={{
              padding: "10px 22px",
              borderRadius: "999px",
              background: "#F59E0B",
              color: "#060B18",
              fontSize: "20px",
              fontWeight: 800,
            }}
          >
            {code}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "1040px" }}>
          <div
            style={{
              fontSize: title.length > 48 ? "46px" : "56px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
            }}
          >
            {title}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "16px" }}>
            {[
              { label: "DATE", value: dateText },
              { label: "DURATION", value: durationText },
              { label: "PATTERN", value: patternText },
              { label: "MARKING", value: negativeText },
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "12px 20px",
                  borderRadius: "14px",
                  background: "rgba(255,255,255,0.1)",
                  border: "1px solid rgba(255,255,255,0.18)",
                }}
              >
                <span style={{ fontSize: "11px", color: "#93C5FD", fontWeight: 700 }}>
                  {item.label}
                </span>
                <span style={{ fontSize: "20px", fontWeight: 800, marginTop: "2px" }}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255,255,255,0.16)",
            paddingTop: "22px",
            fontSize: "18px",
            color: "#CBD5E1",
            fontWeight: 600,
          }}
        >
          <span>Instant Rankings • Full Answer Solutions • Verified Merit Certificate</span>
          <span style={{ color: "#93C5FD", fontWeight: 800 }}>apex-scholar.structurecrm.me</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
