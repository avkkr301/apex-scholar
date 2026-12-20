import { NextResponse } from "next/server";
import { z } from "zod";
import { generateId, mutateDb, nextRegNo, sanitizeUser } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { setSessionCookie } from "@/lib/session";
import { generateUpiQrDataUrl, resolveUpiAmount } from "@/lib/upi";
import { isHttpsRequest, jsonNoStore } from "@/lib/auth-guards";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Valid email is required"),
  mobile: z.string().trim().regex(/^[0-9]{10}$/, "Enter a valid 10-digit mobile number"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  dob: z.string().trim().min(1, "Date of birth is required"),
  gender: z.string().trim().min(1, "Gender is required"),
  college: z.string().trim().min(2, "College name is required"),
  course: z.string().trim().min(2, "Course/Degree is required"),
  branch: z.string().trim().min(2, "Branch/Stream is required"),
  yearSemester: z.string().trim().min(1, "Current year/semester is required"),
  rollNo: z.string().trim().min(1, "College Roll/Enrollment No. is required"),
  city: z.string().trim().min(2, "City is required"),
  state: z.string().trim().min(2, "State is required"),
  examId: z.string().trim().min(1, "Please select an exam"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid registration details" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const now = new Date().toISOString();

    const outcome = await mutateDb((db) => {
      const exam = db.exams.find((e) => e.id === data.examId && e.status !== "ARCHIVED");
      if (!exam) {
        return { error: "Selected exam is not available for registration.", status: 404 as const };
      }

      const existingEmail = db.users.find(
        (u) => u.email.toLowerCase() === data.email.toLowerCase()
      );
      if (existingEmail) {
        return {
          error:
            "An account with this email already exists. Please login to register for more exams or re-upload your payment screenshot.",
          status: 409 as const,
        };
      }

      const userId = generateId("usr");
      const newUser = {
        id: userId,
        role: "student" as const,
        name: data.name,
        email: data.email.toLowerCase(),
        mobile: data.mobile,
        passwordHash: hashPassword(data.password),
        dob: data.dob,
        gender: data.gender,
        college: data.college,
        course: data.course,
        branch: data.branch,
        yearSemester: data.yearSemester,
        rollNo: data.rollNo,
        city: data.city,
        state: data.state,
        createdAt: now,
      };
      db.users.push(newUser);

      const feeAmount = resolveUpiAmount(db.settings, exam.fee);
      const regNo = nextRegNo(db);
      const registration = {
        id: generateId("reg"),
        regNo,
        userId,
        examId: exam.id,
        feeAmount,
        status: "AWAITING_SCREENSHOT" as const,
        paymentConfirmed: false,
        createdAt: now,
        updatedAt: now,
      };
      db.registrations.push(registration);

      return {
        user: sanitizeUser(newUser),
        registration,
        exam: {
          id: exam.id,
          code: exam.code,
          title: exam.title,
          fee: feeAmount,
          examDate: exam.examDate,
          durationMinutes: exam.durationMinutes,
          prizeAmount: exam.prizeAmount,
        },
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

    await setSessionCookie(
      {
        userId: outcome.user.id,
        role: outcome.user.role,
        email: outcome.user.email,
        name: outcome.user.name,
      },
      isHttpsRequest(req)
    );

    const note = `${outcome.settings.upiNotePrefix} ${outcome.registration.regNo}`;
    const qrDataUrl = await generateUpiQrDataUrl({
      upiId: outcome.settings.upiId,
      payeeName: outcome.settings.upiPayeeName,
      amount: outcome.exam.fee,
      note,
    });

    return jsonNoStore(
      {
        user: outcome.user,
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
  } catch {
    return NextResponse.json({ error: "Registration failed. Please try again." }, { status: 500 });
  }
}
