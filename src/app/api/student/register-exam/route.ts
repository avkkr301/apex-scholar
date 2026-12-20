import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createRegistration,
  getExamById,
  getSettings,
  getUserById,
  listRegistrations,
} from "@/lib/repo";
import { getMissingProfileFields } from "@/lib/profile";
import { requireAuth, jsonNoStore } from "@/lib/auth-guards";
import { generateUpiQrDataUrl, resolveUpiAmount } from "@/lib/upi";

const schema = z.object({
  examId: z.string().trim().min(1),
});

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please select a valid exam." }, { status: 400 });
  }

  try {
    const user = await getUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const profileCheck = getMissingProfileFields(user);
    if (!profileCheck.isComplete) {
      return NextResponse.json(
        {
          error: `Please complete your profile before applying for an exam (missing: ${profileCheck.missing.slice(0, 3).join(", ")}${profileCheck.missing.length > 3 ? ` +${profileCheck.missing.length - 3} more` : ""}).`,
          code: "PROFILE_INCOMPLETE",
          missingFields: profileCheck.missing,
        },
        { status: 400 }
      );
    }

    const exam = await getExamById(parsed.data.examId);
    if (!exam || exam.status === "ARCHIVED") {
      return NextResponse.json({ error: "Exam not found." }, { status: 404 });
    }

    const myRegs = await listRegistrations({ userId: session.userId, examId: exam.id });
    if (myRegs.length > 0) {
      return NextResponse.json(
        { error: "You are already registered for this exam." },
        { status: 409 }
      );
    }

    const settings = await getSettings();
    const feeAmount = resolveUpiAmount(settings, exam.fee);
    const registration = await createRegistration(session.userId, exam.id, feeAmount);

    const note = `${settings.upiNotePrefix} ${registration.regNo}`;
    const qrDataUrl = await generateUpiQrDataUrl({
      upiId: settings.upiId,
      payeeName: settings.upiPayeeName,
      amount: feeAmount > 0 ? feeAmount : undefined,
      note,
    });

    return jsonNoStore(
      {
        registration,
        exam: { id: exam.id, title: exam.title, code: exam.code, fee: feeAmount },
        payment: {
          upiPayeeName: settings.upiPayeeName,
          amount: feeAmount,
          note,
          qrDataUrl,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Enrollment failed." },
      { status: 500 }
    );
  }
}
