import { NextResponse } from "next/server";
import { z } from "zod";
import { getExamById, getRegistrationByRegNo, getSettings, getUserById } from "@/lib/repo";
import { generateUpiQrDataUrl, resolveUpiAmount } from "@/lib/upi";
import { jsonNoStore } from "@/lib/auth-guards";

const lookupSchema = z.object({
  regNo: z.string().trim().min(4, "Enter your Registration No."),
  contact: z.string().trim().min(4, "Enter your registered email or mobile number"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = lookupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid lookup input" },
        { status: 400 }
      );
    }

    const registration = await getRegistrationByRegNo(parsed.data.regNo);
    if (!registration) {
      return NextResponse.json(
        { error: "No registration found with that Registration No." },
        { status: 404 }
      );
    }

    const user = await getUserById(registration.userId);
    const contactNorm = parsed.data.contact.toLowerCase();
    if (
      !user ||
      (user.email.toLowerCase() !== contactNorm && user.mobile !== parsed.data.contact)
    ) {
      return NextResponse.json(
        { error: "Email or mobile number does not match this Registration No." },
        { status: 403 }
      );
    }

    const [exam, settings] = await Promise.all([
      getExamById(registration.examId),
      getSettings(),
    ]);

    const activeAmount = resolveUpiAmount(settings, registration.feeAmount);
    const note = `${settings.upiNotePrefix} ${registration.regNo}`;
    const qrDataUrl = await generateUpiQrDataUrl({
      upiId: settings.upiId,
      payeeName: settings.upiPayeeName,
      amount: activeAmount > 0 ? activeAmount : undefined,
      note,
    });

    return jsonNoStore({
      registration: {
        id: registration.id,
        regNo: registration.regNo,
        status: registration.status,
        feeAmount: registration.feeAmount,
        paymentConfirmed: registration.paymentConfirmed,
        utrNumber: registration.utrNumber,
        screenshotFilename: registration.screenshotFilename,
        screenshotOriginalName: registration.screenshotOriginalName,
        screenshotUploadedAt: registration.screenshotUploadedAt,
        rejectionReason: registration.rejectionReason,
        createdAt: registration.createdAt,
        updatedAt: registration.updatedAt,
      },
      student: {
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        college: user.college,
        course: user.course,
      },
      exam: exam
        ? {
            id: exam.id,
            title: exam.title,
            code: exam.code,
            examDate: exam.examDate,
            durationMinutes: exam.durationMinutes,
            prizeAmount: exam.prizeAmount,
            status: exam.status,
          }
        : null,
      payment: {
        upiPayeeName: settings.upiPayeeName,
        amount: activeAmount,
        note,
        qrDataUrl,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lookup failed. Please try again." },
      { status: 500 }
    );
  }
}
