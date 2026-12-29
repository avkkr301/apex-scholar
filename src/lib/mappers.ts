import type {
  AttemptStatus,
  ContactMessage,
  ContactMessageStatus,
  Exam,
  ExamAttempt,
  ExamResult,
  ExamStatus,
  OptionKey,
  PromoCode,
  Question,
  QuestionReviewItem,
  Registration,
  RegistrationStatus,
  SafeUser,
  SampleLeaderboard,
  SampleLeaderboardEntry,
  SiteSettings,
  UserRole,
  ViolationEvent,
  ViolationType,
} from "./types";

import { normalizePrizeTiers } from "./prizes";

type Row = Record<string, unknown>;

export function mapSettings(row: Row): SiteSettings {
  return {
    siteName: String(row.site_name ?? "Apex Scholar Arena"),
    tagline: String(row.tagline ?? ""),
    announcement: String(row.announcement ?? ""),
    heroTitle: String(row.hero_title ?? ""),
    heroSubtitle: String(row.hero_subtitle ?? ""),
    topperPrizeAmount: Number(row.topper_prize_amount ?? 10000),
    prizeDescription: String(row.prize_description ?? ""),
    upiId: String(row.upi_id ?? ""),
    upiPayeeName: String(row.upi_payee_name ?? ""),
    upiNotePrefix: String(row.upi_note_prefix ?? "APEXEXAM"),
    upiAmountMode:
      row.upi_amount_mode === "CUSTOM" ? "CUSTOM" : "EXAM_AUTO",
    upiCustomAmount: Number(row.upi_custom_amount ?? 0),
    contactEmail: String(row.contact_email ?? ""),
    contactPhone: String(row.contact_phone ?? ""),
    defaultMaxTabSwitches: Number(row.default_max_tab_switches ?? 3),
    minRedemptionAmount:
      row.min_redemption_amount !== null && row.min_redemption_amount !== undefined
        ? Math.max(1, Number(row.min_redemption_amount))
        : 1,
    maxRedemptionAmount:
      row.max_redemption_amount !== null && row.max_redemption_amount !== undefined
        ? Math.max(1, Number(row.max_redemption_amount))
        : 50000,
    maxDailyRedemptions:
      row.max_daily_redemptions !== null && row.max_daily_redemptions !== undefined
        ? Math.max(0, Number(row.max_daily_redemptions))
        : 3,
    upiChangeCooldownHours:
      row.upi_change_cooldown_hours !== null && row.upi_change_cooldown_hours !== undefined
        ? Math.max(0, Number(row.upi_change_cooldown_hours))
        : 24,
    rules: Array.isArray(row.rules) ? row.rules.map(String) : [],
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapProfile(row: Row): SafeUser {
  const rawRole = String(row.role ?? "student");
  const role: UserRole =
    rawRole === "admin" ? "admin" : rawRole === "teacher" ? "teacher" : "student";
  return {
    id: String(row.id),
    role,
    name: String(row.name ?? ""),
    email: String(row.email ?? ""),
    mobile: String(row.mobile ?? ""),
    dob: row.dob ? String(row.dob) : undefined,
    gender: row.gender ? String(row.gender) : undefined,
    college: row.college ? String(row.college) : undefined,
    course: row.course ? String(row.course) : undefined,
    branch: row.branch ? String(row.branch) : undefined,
    yearSemester: row.year_semester ? String(row.year_semester) : undefined,
    rollNo: row.roll_no ? String(row.roll_no) : undefined,
    city: row.city ? String(row.city) : undefined,
    state: row.state ? String(row.state) : undefined,
    payoutUpiId: row.payout_upi_id ? String(row.payout_upi_id) : undefined,
    payoutUpiHolder: row.payout_upi_holder ? String(row.payout_upi_holder) : undefined,
    payoutUpiUpdatedAt: row.payout_upi_updated_at ? String(row.payout_upi_updated_at) : undefined,
    subjectSpecialty: row.subject_specialty ? String(row.subject_specialty) : undefined,
    bio: row.bio ? String(row.bio) : undefined,
    qualification: row.qualification ? String(row.qualification) : undefined,
    experienceYears:
      row.experience_years !== null && row.experience_years !== undefined
        ? Number(row.experience_years)
        : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapExam(row: Row): Exam {
  return {
    id: String(row.id),
    code: String(row.code),
    title: String(row.title),
    category: String(row.category),
    description: String(row.description),
    examDate: String(row.exam_date),
    durationMinutes: Number(row.duration_minutes ?? 30),
    fee: Number(row.fee ?? 0),
    prizeAmount: Number(row.prize_amount ?? 10000),
    prizeDetails: String(row.prize_details ?? ""),
    prizeTiers:
      Array.isArray(row.prize_tiers) && row.prize_tiers.length > 0
        ? normalizePrizeTiers(row.prize_tiers, 0)
        : undefined,
    negativeMarks: Number(row.negative_marks ?? 0),
    passingPercentage: Number(row.passing_percentage ?? 40),
    maxTabSwitches: Number(row.max_tab_switches ?? 3),
    plannedQuestions:
      row.planned_questions !== null && row.planned_questions !== undefined
        ? Number(row.planned_questions)
        : null,
    plannedMarks:
      row.planned_marks !== null && row.planned_marks !== undefined
        ? Number(row.planned_marks)
        : null,
    shuffleQuestions: Boolean(row.shuffle_questions),
    instructions: Array.isArray(row.instructions) ? row.instructions.map(String) : [],
    status: (row.status as ExamStatus) ?? "UPCOMING",
    featured: Boolean(row.featured),
    visibleOnLanding: Boolean(row.visible_on_landing),
    resultsPublished: Boolean(row.results_published),
    resultsGeneratedAt: row.results_generated_at ? String(row.results_generated_at) : undefined,
    broadcastMessage: row.broadcast_message ? String(row.broadcast_message) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapContactMessage(row: Row): ContactMessage {
  const statusRaw = String(row.status ?? "NEW");
  const status: ContactMessageStatus =
    statusRaw === "IN_REVIEW" || statusRaw === "RESOLVED" ? statusRaw : "NEW";
  return {
    id: String(row.id),
    ticketId: String(row.ticket_id ?? ""),
    userId: row.user_id ? String(row.user_id) : undefined,
    name: String(row.name ?? ""),
    replyContact: String(row.reply_contact ?? ""),
    regNo: row.reg_no ? String(row.reg_no) : undefined,
    category: String(row.category ?? "General Inquiry"),
    subject: String(row.subject ?? ""),
    message: String(row.message ?? ""),
    status,
    adminReply: row.admin_reply ? String(row.admin_reply) : undefined,
    repliedAt: row.replied_at ? String(row.replied_at) : undefined,
    adminNote: row.admin_note ? String(row.admin_note) : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapSampleLeaderboard(row: Row): SampleLeaderboard {
  const rawEntries = Array.isArray(row.entries) ? row.entries : [];
  const entries: SampleLeaderboardEntry[] = rawEntries
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item, idx) => ({
      rank: Math.max(1, Math.floor(Number(item.rank ?? idx + 1))),
      studentName: String(item.studentName ?? item.student_name ?? "Student"),
      college: String(item.college ?? "—"),
      ...(item.course ? { course: String(item.course) } : {}),
      score: Math.max(0, Number(item.score ?? 0)),
      totalMarks: Math.max(1, Number(item.totalMarks ?? item.total_marks ?? row.total_marks ?? 100)),
      accuracy: Math.max(0, Math.min(100, Number(item.accuracy ?? 0))),
      timeTakenSeconds: Math.max(
        1,
        Math.floor(Number(item.timeTakenSeconds ?? item.time_taken_seconds ?? 1800))
      ),
    }))
    .sort((a, b) => a.rank - b.rank);

  return {
    id: String(row.id),
    examId: row.exam_id ? String(row.exam_id) : null,
    examCode: String(row.exam_code ?? ""),
    examTitle: String(row.exam_title ?? ""),
    examCategory: String(row.exam_category ?? "Mock Assessment"),
    examDate: row.exam_date ? String(row.exam_date) : null,
    durationMinutes: Number(row.duration_minutes ?? 60),
    totalMarks: Number(row.total_marks ?? 100),
    visible: row.visible !== false,
    entries,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapQuestion(row: Row): Question {
  const optAHi = row.option_a_hi ? String(row.option_a_hi).trim() : "";
  const optBHi = row.option_b_hi ? String(row.option_b_hi).trim() : "";
  const optCHi = row.option_c_hi ? String(row.option_c_hi).trim() : "";
  const optDHi = row.option_d_hi ? String(row.option_d_hi).trim() : "";
  const optionsHi: Partial<Record<OptionKey, string>> = {};
  if (optAHi) optionsHi.A = optAHi;
  if (optBHi) optionsHi.B = optBHi;
  if (optCHi) optionsHi.C = optCHi;
  if (optDHi) optionsHi.D = optDHi;

  return {
    id: String(row.id),
    examId: String(row.exam_id),
    order: Number(row.question_order ?? 1),
    text: String(row.text),
    options: {
      A: String(row.option_a),
      B: String(row.option_b),
      C: String(row.option_c),
      D: String(row.option_d),
    },
    correctOption: (row.correct_option as OptionKey) ?? "A",
    marks: Number(row.marks ?? 4),
    explanation: row.explanation ? String(row.explanation) : undefined,
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    textHi: row.text_hi ? String(row.text_hi) : undefined,
    optionsHi: Object.keys(optionsHi).length > 0 ? optionsHi : undefined,
    explanationHi: row.explanation_hi ? String(row.explanation_hi) : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapPromoCode(row: Row): PromoCode {
  return {
    id: String(row.id),
    code: String(row.code ?? "").toUpperCase(),
    examId: row.exam_id ? String(row.exam_id) : null,
    discountPercent: Number(row.discount_percent ?? 0),
    maxUses:
      row.max_uses !== null && row.max_uses !== undefined ? Number(row.max_uses) : null,
    usedCount: Number(row.used_count ?? 0),
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    isActive: row.is_active !== false,
    description: row.description ? String(row.description) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapRegistration(row: Row): Registration {
  const pathVal = row.screenshot_path ? String(row.screenshot_path) : undefined;
  return {
    id: String(row.id),
    regNo: String(row.reg_no),
    userId: String(row.user_id),
    examId: String(row.exam_id),
    feeAmount: Number(row.fee_amount ?? 0),
    originalFee:
      row.original_fee !== null && row.original_fee !== undefined
        ? Number(row.original_fee)
        : undefined,
    discountAmount:
      row.discount_amount !== null && row.discount_amount !== undefined
        ? Number(row.discount_amount)
        : undefined,
    promoCode: row.promo_code ? String(row.promo_code) : undefined,
    promoCodeId: row.promo_code_id ? String(row.promo_code_id) : undefined,
    walletAmountUsed:
      row.wallet_amount_used !== null && row.wallet_amount_used !== undefined
        ? Number(row.wallet_amount_used)
        : 0,
    status: (row.status as RegistrationStatus) ?? "AWAITING_SCREENSHOT",
    paymentConfirmed: Boolean(row.payment_confirmed),
    utrNumber: row.utr_number ? String(row.utr_number) : undefined,
    // Encode storage path safely as URL-friendly filename token for /api/uploads/[filename]
    screenshotFilename: pathVal ? encodeURIComponent(pathVal) : undefined,
    screenshotOriginalName: row.screenshot_original_name
      ? String(row.screenshot_original_name)
      : undefined,
    screenshotUploadedAt: row.screenshot_uploaded_at
      ? String(row.screenshot_uploaded_at)
      : undefined,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : undefined,
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : undefined,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapViolation(row: Row): ViolationEvent {
  return {
    type: (row.type as ViolationType) ?? "TAB_SWITCH",
    detail: String(row.detail ?? ""),
    timestamp: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapAttempt(row: Row, violations: ViolationEvent[] = []): ExamAttempt {
  return {
    id: String(row.id),
    examId: String(row.exam_id),
    userId: String(row.user_id),
    registrationId: String(row.registration_id),
    regNo: String(row.reg_no),
    questionOrder: Array.isArray(row.question_order) ? row.question_order.map(String) : [],
    answers:
      row.answers && typeof row.answers === "object"
        ? (row.answers as Record<string, OptionKey | null>)
        : {},
    markedForReview: Array.isArray(row.marked_for_review)
      ? row.marked_for_review.map(String)
      : [],
    startedAt: String(row.started_at),
    expiresAt: String(row.expires_at),
    submittedAt: row.submitted_at ? String(row.submitted_at) : undefined,
    status: (row.status as AttemptStatus) ?? "IN_PROGRESS",
    tabSwitchCount: Number(row.tab_switch_count ?? 0),
    violations,
  };
}

export function mapResult(row: Row): ExamResult {
  return {
    id: String(row.id),
    examId: String(row.exam_id),
    attemptId: String(row.attempt_id),
    userId: String(row.user_id),
    registrationId: String(row.registration_id),
    regNo: String(row.reg_no),
    studentName: String(row.student_name ?? "Unknown Student"),
    college: String(row.college ?? "—"),
    course: String(row.course ?? "—"),
    email: String(row.email ?? ""),
    mobile: String(row.mobile ?? ""),
    totalQuestions: Number(row.total_questions ?? 0),
    correctCount: Number(row.correct_count ?? 0),
    wrongCount: Number(row.wrong_count ?? 0),
    unansweredCount: Number(row.unanswered_count ?? 0),
    score: Number(row.score ?? 0),
    totalMarks: Number(row.total_marks ?? 0),
    percentage: Number(row.percentage ?? 0),
    accuracy: Number(row.accuracy ?? 0),
    passed: Boolean(row.passed),
    rank: Number(row.rank ?? 0),
    totalParticipants: Number(row.total_participants ?? 0),
    timeTakenSeconds: Number(row.time_taken_seconds ?? 0),
    attemptStatus: (row.attempt_status as AttemptStatus) ?? "SUBMITTED",
    tabSwitchCount: Number(row.tab_switch_count ?? 0),
    violationCount: Number(row.violation_count ?? 0),
    breakdown: Array.isArray(row.breakdown) ? (row.breakdown as QuestionReviewItem[]) : [],
    generatedAt: String(row.generated_at ?? new Date().toISOString()),
  };
}
