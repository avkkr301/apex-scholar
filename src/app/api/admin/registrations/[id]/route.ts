import { NextResponse } from "next/server";
import { z } from "zod";
import { getExamById, getUserById, moderateRegistration } from "@/lib/repo";
import { sendPaymentApprovedEmail, sendPaymentRejectedEmail } from "@/lib/email";
import { requireAdmin, jsonNoStore } from "@/lib/auth-guards";

const schema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  rejectionReason: z.string().trim().max(300).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status update" }, { status: 400 });
  }

  try {
    const registration = await moderateRegistration(
      id,
      parsed.data.status,
      session.userId,
      parsed.data.rejectionReason
    );
    if (!registration) {
      return NextResponse.json({ error: "Registration not found" }, { status: 404 });
    }

    // Best-effort email alert (silently no-ops if Resend env vars are not configured)
    Promise.all([getUserById(registration.userId), getExamById(registration.examId)])
      .then(([student, exam]) => {
        if (!student?.email || !exam) return;
        if (parsed.data.status === "APPROVED") {
          return sendPaymentApprovedEmail({
            to: student.email,
            studentName: student.name,
            examTitle: exam.title,
            regNo: registration.regNo,
            examDate: exam.examDate,
          });
        }
        return sendPaymentRejectedEmail({
          to: student.email,
          studentName: student.name,
          examTitle: exam.title,
          regNo: registration.regNo,
          reason:
            registration.rejectionReason ||
            "Payment screenshot could not be verified. Please re-upload a clear screenshot.",
        });
      })
      .catch(() => {});

    return jsonNoStore({ registration });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update registration." },
      { status: 500 }
    );
  }
}
