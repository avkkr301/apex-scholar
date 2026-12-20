import { NextResponse } from "next/server";
import { z } from "zod";
import { generateId, mutateDb, nextRegNo } from "@/lib/db";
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

  const outcome = await mutateDb((db) => {
    const exam = db.exams.find((e) => e.id === parsed.data.examId && e.status !== "ARCHIVED");
    if (!exam) return { error: "Exam not found.", status: 404 as const };

    const existing = db.registrations.find(
      (r) => r.userId === session.userId && r.examId === exam.id
    );
    if (existing) {
      return { error: "You are already registered for this exam.", status: 409 as const };
    }

    const feeAmount = resolveUpiAmount(db.settings, exam.fee);
    const now = new Date().toISOString();
    const registration = {
      id: generateId("reg"),
      regNo: nextRegNo(db),
      userId: session.userId,
      examId: exam.id,
      feeAmount,
      status: "AWAITING_SCREENSHOT" as const,
      paymentConfirmed: false,
      createdAt: now,
      updatedAt: now,
    };
    db.registrations.push(registration);

    return {
      registration,
      exam: { id: exam.id, title: exam.title, code: exam.code, fee: feeAmount },
      settings: {
        upiId: db.settings.upiId,
        upiPayeeName: db.settings.upiPayeeName,
        upiNotePrefix: db.settings.upiNotePrefix,
      },
    };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  const note = `${outcome.settings.upiNotePrefix} ${outcome.registration.regNo}`;
  const qrDataUrl = await generateUpiQrDataUrl({
    upiId: outcome.settings.upiId,
    payeeName: outcome.settings.upiPayeeName,
    amount: outcome.exam.fee,
    note,
  });

  return jsonNoStore(
    {
      registration: outcome.registration,
      exam: outcome.exam,
      payment: {
        upiPayeeName: outcome.settings.upiPayeeName,
        amount: outcome.exam.fee,
        note,
        qrDataUrl,
      },
    },
    { status: 201 }
  );
}
