import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  createRegistration,
  getExamById,
  getSettings,
  getUserByEmail,
  getUserById,
} from "@/lib/repo";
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
  examId: z.string().trim().optional().default(""),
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
    const exam = data.examId ? await getExamById(data.examId) : null;
    if (data.examId && (!exam || exam.status === "ARCHIVED")) {
      return NextResponse.json(
        { error: "Selected exam is not available for registration." },
        { status: 404 }
      );
    }

    const existing = await getUserByEmail(data.email);
    if (existing) {
      return NextResponse.json(
        {
          error:
            "An account with this email already exists. Please login to register for more exams or re-upload your payment screenshot.",
        },
        { status: 409 }
      );
    }

    const sb = getSupabaseAdmin();
    const { data: createdAuth, error: authErr } = await sb.auth.admin.createUser({
      email: data.email.toLowerCase(),
      password: data.password,
      email_confirm: true,
      user_metadata: {
        name: data.name,
        mobile: data.mobile,
        dob: data.dob,
        gender: data.gender,
        college: data.college,
        course: data.course,
        branch: data.branch,
        year_semester: data.yearSemester,
        roll_no: data.rollNo,
        city: data.city,
        state: data.state,
      },
    });

    if (authErr || !createdAuth.user) {
      return NextResponse.json(
        { error: authErr?.message ?? "Failed to create student account." },
        { status: 400 }
      );
    }

    const userId = createdAuth.user.id;
    // Ensure profile exists with full details (in case trigger ran or was skipped)
    await sb.from("profiles").upsert(
      {
        id: userId,
        role: "student",
        name: data.name,
        email: data.email.toLowerCase(),
        mobile: data.mobile,
        dob: data.dob,
        gender: data.gender,
        college: data.college,
        course: data.course,
        branch: data.branch,
        year_semester: data.yearSemester,
        roll_no: data.rollNo,
        city: data.city,
        state: data.state,
      },
      { onConflict: "id" }
    );

    const profile = await getUserById(userId);

    await setSessionCookie(
      {
        userId,
        role: "student",
        email: data.email.toLowerCase(),
        name: data.name,
      },
      isHttpsRequest(req)
    );

    if (!exam) {
      return jsonNoStore(
        {
          user: profile,
          registration: null,
          exam: null,
          payment: null,
        },
        { status: 201 }
      );
    }

    const settings = await getSettings();
    const feeAmount = resolveUpiAmount(settings, exam.fee);
    const registration = await createRegistration(userId, exam.id, feeAmount);

    const note = `${settings.upiNotePrefix} ${registration.regNo}`;
    const qrDataUrl = await generateUpiQrDataUrl({
      upiId: settings.upiId,
      payeeName: settings.upiPayeeName,
      amount: feeAmount > 0 ? feeAmount : undefined,
      note,
    });

    return jsonNoStore(
      {
        user: profile,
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
      { error: err instanceof Error ? err.message : "Registration failed. Please try again." },
      { status: 500 }
    );
  }
}
