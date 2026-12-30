import { getSupabaseAdmin, SCREENSHOT_BUCKET } from "./supabase";
import {
  mapAttempt,
  mapContactMessage,
  mapExam,
  mapProfile,
  mapPromoCode,
  mapQuestion,
  mapRegistration,
  mapResult,
  mapSampleLeaderboard,
  mapSettings,
  mapViolation,
} from "./mappers";
import type {
  ContactMessage,
  ContactMessageStatus,
  Exam,
  ExamAttempt,
  ExamResult,
  ExamStatus,
  OptionKey,
  PrizeTier,
  PromoCode,
  Question,
  Registration,
  SafeUser,
  SampleLeaderboard,
  SampleLeaderboardEntry,
  SiteSettings,
  ViolationEvent,
} from "./types";

const DEFAULT_SETTINGS: SiteSettings = {
  siteName: "Apex Scholar Arena",
  tagline: "India's Proctored Competitive Scholarship Exams",
  announcement:
    "Registrations OPEN — Topper of every exam wins ₹10,000 Cash Prize + Official Rank Certificate!",
  heroTitle: "Compete Fairly. Prove Your Rank. Win ₹10,000.",
  heroSubtitle:
    "A strictly proctored competitive exam platform for college students. Pay via any UPI app (Google Pay, PhonePe, Paytm), get verified fast, take the timed fullscreen exam, and unlock permanent rank analytics & answer keys.",
  topperPrizeAmount: 10000,
  prizeDescription:
    "Rank #1 topper in every scheduled competitive exam wins a direct ₹10,000 scholarship cash prize plus a verified National Merit Certificate.",
  upiId: "examarena@okaxis",
  upiPayeeName: "Apex Scholar Exams",
  upiNotePrefix: "APEXEXAM",
  upiAmountMode: "EXAM_AUTO",
  upiCustomAmount: 0,
  contactEmail: "",
  contactPhone: "",
  defaultMaxTabSwitches: 3,
  minRedemptionAmount: 1,
  maxRedemptionAmount: 50000,
  maxDailyRedemptions: 3,
  upiChangeCooldownHours: 24,
  rules: [
    "No AI tools (ChatGPT, Gemini, Copilot, etc.), search engines, or external notes allowed.",
    "Exam runs strictly in Fullscreen Mode — exiting fullscreen or switching tabs logs a violation strike.",
    "Copy, paste, right-click, print, screen-split, and DevTools shortcuts are actively blocked.",
    "Exceeding the maximum allowed strikes automatically terminates and submits your exam.",
    "Every question is auto-saved; server-enforced timers submit automatically at 00:00.",
  ],
  updatedAt: new Date().toISOString(),
};

let _settingsCache: { value: SiteSettings; expiresAt: number } | null = null;
const SETTINGS_CACHE_TTL_MS = 30_000;

export function clearSettingsCache(): void {
  _settingsCache = null;
}

export async function getSettings(): Promise<SiteSettings> {
  if (_settingsCache && _settingsCache.expiresAt > Date.now()) {
    return _settingsCache.value;
  }
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("site_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const value = data ? mapSettings(data) : DEFAULT_SETTINGS;
  _settingsCache = { value, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
  return value;
}

export async function updateSettings(patch: Partial<SiteSettings>): Promise<SiteSettings> {
  const sb = getSupabaseAdmin();
  const payload: Record<string, unknown> = { id: 1 };
  if (patch.siteName !== undefined) payload.site_name = patch.siteName;
  if (patch.tagline !== undefined) payload.tagline = patch.tagline;
  if (patch.announcement !== undefined) payload.announcement = patch.announcement;
  if (patch.heroTitle !== undefined) payload.hero_title = patch.heroTitle;
  if (patch.heroSubtitle !== undefined) payload.hero_subtitle = patch.heroSubtitle;
  if (patch.topperPrizeAmount !== undefined) payload.topper_prize_amount = patch.topperPrizeAmount;
  if (patch.prizeDescription !== undefined) payload.prize_description = patch.prizeDescription;
  if (patch.upiId !== undefined) payload.upi_id = patch.upiId;
  if (patch.upiPayeeName !== undefined) payload.upi_payee_name = patch.upiPayeeName;
  if (patch.upiNotePrefix !== undefined) payload.upi_note_prefix = patch.upiNotePrefix;
  if (patch.upiAmountMode !== undefined) payload.upi_amount_mode = patch.upiAmountMode;
  if (patch.upiCustomAmount !== undefined) payload.upi_custom_amount = patch.upiCustomAmount;
  if (patch.contactEmail !== undefined) payload.contact_email = patch.contactEmail;
  if (patch.contactPhone !== undefined) payload.contact_phone = patch.contactPhone;
  if (patch.defaultMaxTabSwitches !== undefined)
    payload.default_max_tab_switches = patch.defaultMaxTabSwitches;
  if (patch.minRedemptionAmount !== undefined)
    payload.min_redemption_amount = patch.minRedemptionAmount;
  if (patch.maxRedemptionAmount !== undefined)
    payload.max_redemption_amount = patch.maxRedemptionAmount;
  if (patch.maxDailyRedemptions !== undefined)
    payload.max_daily_redemptions = patch.maxDailyRedemptions;
  if (patch.upiChangeCooldownHours !== undefined)
    payload.upi_change_cooldown_hours = patch.upiChangeCooldownHours;
  if (patch.rules !== undefined) payload.rules = patch.rules;
  payload.updated_at = new Date().toISOString();

  let { data, error } = await sb
    .from("site_settings")
    .upsert(payload, { onConflict: "id" })
    .select("*")
    .single();
  for (let attempt = 0; attempt < 3 && error; attempt++) {
    const msg = error.message ?? "";
    let stripped = false;
    if (msg.includes("upi_amount_mode") || msg.includes("upi_custom_amount")) {
      delete payload.upi_amount_mode;
      delete payload.upi_custom_amount;
      stripped = true;
    }
    if (
      msg.includes("min_redemption_amount") ||
      msg.includes("max_redemption_amount") ||
      msg.includes("max_daily_redemptions") ||
      msg.includes("upi_change_cooldown_hours")
    ) {
      delete payload.min_redemption_amount;
      delete payload.max_redemption_amount;
      delete payload.max_daily_redemptions;
      delete payload.upi_change_cooldown_hours;
      stripped = true;
    }
    if (!stripped) break;
    const retry = await sb
      .from("site_settings")
      .upsert(payload, { onConflict: "id" })
      .select("*")
      .single();
    data = retry.data;
    error = retry.error;
  }
  if (error) throw new Error(error.message);
  const mapped = mapSettings(data);
  _settingsCache = { value: mapped, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
  return mapped;
}

export async function getUserById(id: string): Promise<SafeUser | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from("profiles").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapProfile(data) : null;
}

export async function getUserByEmail(email: string): Promise<SafeUser | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("profiles")
    .select("*")
    .eq("email", email.toLowerCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapProfile(data) : null;
}

export async function updateUserProfile(
  userId: string,
  patch: {
    name?: string;
    mobile?: string;
    dob?: string | null;
    gender?: string | null;
    college?: string | null;
    course?: string | null;
    branch?: string | null;
    yearSemester?: string | null;
    rollNo?: string | null;
    city?: string | null;
    state?: string | null;
  }
): Promise<SafeUser> {
  const sb = getSupabaseAdmin();
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.mobile !== undefined) payload.mobile = patch.mobile;
  if (patch.dob !== undefined) payload.dob = patch.dob || null;
  if (patch.gender !== undefined) payload.gender = patch.gender || null;
  if (patch.college !== undefined) payload.college = patch.college || null;
  if (patch.course !== undefined) payload.course = patch.course || null;
  if (patch.branch !== undefined) payload.branch = patch.branch || null;
  if (patch.yearSemester !== undefined) payload.year_semester = patch.yearSemester || null;
  if (patch.rollNo !== undefined) payload.roll_no = patch.rollNo || null;
  if (patch.city !== undefined) payload.city = patch.city || null;
  if (patch.state !== undefined) payload.state = patch.state || null;

  const { data, error } = await sb
    .from("profiles")
    .update(payload)
    .eq("id", userId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return mapProfile(data);
}

export interface AuthUserStatus {
  isActive: boolean;
  bannedUntil: string | null;
  lastSignInAt: string | null;
}

const authStatusCache = new Map<string, { isActive: boolean; expiresAt: number }>();
const AUTH_STATUS_TTL_MS = 15_000;

function isBannedUntilActive(bannedUntil?: string | null): boolean {
  if (!bannedUntil) return true;
  const ts = new Date(bannedUntil).getTime();
  return Number.isNaN(ts) || ts <= Date.now();
}

export async function getAuthUsersStatusMap(): Promise<Map<string, AuthUserStatus>> {
  const sb = getSupabaseAdmin();
  const map = new Map<string, AuthUserStatus>();
  let page = 1;
  const perPage = 1000;

  while (true) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(error.message);
    const users = data?.users ?? [];
    for (const u of users) {
      const bannedUntil =
        (u as { banned_until?: string | null }).banned_until ?? null;
      const status: AuthUserStatus = {
        isActive: isBannedUntilActive(bannedUntil),
        bannedUntil,
        lastSignInAt: u.last_sign_in_at ?? null,
      };
      map.set(u.id, status);
      authStatusCache.set(u.id, {
        isActive: status.isActive,
        expiresAt: Date.now() + AUTH_STATUS_TTL_MS,
      });
    }
    if (users.length < perPage) break;
    page += 1;
  }

  return map;
}

export async function isAuthUserActive(userId: string): Promise<boolean> {
  const now = Date.now();
  const cached = authStatusCache.get(userId);
  if (cached && cached.expiresAt > now) {
    return cached.isActive;
  }
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.auth.admin.getUserById(userId);
  if (error || !data?.user) {
    return false;
  }
  const bannedUntil =
    (data.user as { banned_until?: string | null }).banned_until ?? null;
  const isActive = isBannedUntilActive(bannedUntil);
  authStatusCache.set(userId, { isActive, expiresAt: now + AUTH_STATUS_TTL_MS });
  return isActive;
}

export async function setAuthUserActive(
  userId: string,
  active: boolean
): Promise<AuthUserStatus> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.auth.admin.updateUserById(userId, {
    ban_duration: active ? "none" : "876000h",
  });
  if (error || !data?.user) {
    throw new Error(error?.message ?? "Failed to update account status.");
  }
  const bannedUntil =
    (data.user as { banned_until?: string | null }).banned_until ?? null;
  const status: AuthUserStatus = {
    isActive: isBannedUntilActive(bannedUntil),
    bannedUntil,
    lastSignInAt: data.user.last_sign_in_at ?? null,
  };
  authStatusCache.set(userId, {
    isActive: status.isActive,
    expiresAt: Date.now() + AUTH_STATUS_TTL_MS,
  });
  return status;
}

export async function listUsers(): Promise<SafeUser[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapProfile);
}

export async function listExams(): Promise<Exam[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("exams")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapExam);
}

export async function getExamById(id: string): Promise<Exam | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from("exams").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapExam(data) : null;
}

export async function createExam(input: {
  code: string;
  title: string;
  category: string;
  description: string;
  examDate: string;
  durationMinutes: number;
  fee: number;
  prizeAmount: number;
  prizeDetails: string;
  prizeTiers?: PrizeTier[];
  negativeMarks: number;
  passingPercentage: number;
  maxTabSwitches: number;
  plannedQuestions?: number | null;
  plannedMarks?: number | null;
  shuffleQuestions: boolean;
  instructions: string[];
  status: ExamStatus;
  featured: boolean;
  visibleOnLanding: boolean;
}): Promise<Exam> {
  const sb = getSupabaseAdmin();
  const payload: Record<string, unknown> = {
    code: input.code.toUpperCase(),
    title: input.title,
    category: input.category,
    description: input.description,
    exam_date: input.examDate,
    duration_minutes: input.durationMinutes,
    fee: input.fee,
    prize_amount: input.prizeAmount,
    prize_details: input.prizeDetails,
    prize_tiers: input.prizeTiers ?? null,
    negative_marks: input.negativeMarks,
    passing_percentage: input.passingPercentage,
    max_tab_switches: input.maxTabSwitches,
    planned_questions: input.plannedQuestions ?? null,
    planned_marks: input.plannedMarks ?? null,
    shuffle_questions: input.shuffleQuestions,
    instructions: input.instructions,
    status: input.status,
    featured: input.featured,
    visible_on_landing: input.visibleOnLanding,
  };

  let { data, error } = await sb.from("exams").insert(payload).select("*").single();
  if (
    error &&
    (error.message.includes("planned_questions") ||
      error.message.includes("planned_marks") ||
      error.message.includes("prize_tiers"))
  ) {
    if (error.message.includes("prize_tiers")) delete payload.prize_tiers;
    if (error.message.includes("planned_questions") || error.message.includes("planned_marks")) {
      delete payload.planned_questions;
      delete payload.planned_marks;
    }
    const retry = await sb.from("exams").insert(payload).select("*").single();
    if (retry.error && retry.error.message.includes("prize_tiers")) {
      delete payload.prize_tiers;
      const retry2 = await sb.from("exams").insert(payload).select("*").single();
      data = retry2.data;
      error = retry2.error;
    } else {
      data = retry.data;
      error = retry.error;
    }
  }
  if (error) throw new Error(error.message);
  return mapExam(data);
}

export async function updateExam(
  id: string,
  patch: Partial<Exam>
): Promise<Exam | null> {
  const sb = getSupabaseAdmin();
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.code !== undefined) row.code = patch.code.toUpperCase();
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.category !== undefined) row.category = patch.category;
  if (patch.description !== undefined) row.description = patch.description;
  if (patch.examDate !== undefined) row.exam_date = patch.examDate;
  if (patch.durationMinutes !== undefined) row.duration_minutes = patch.durationMinutes;
  if (patch.fee !== undefined) row.fee = patch.fee;
  if (patch.prizeAmount !== undefined) row.prize_amount = patch.prizeAmount;
  if (patch.prizeDetails !== undefined) row.prize_details = patch.prizeDetails;
  if (patch.prizeTiers !== undefined) row.prize_tiers = patch.prizeTiers;
  if (patch.negativeMarks !== undefined) row.negative_marks = patch.negativeMarks;
  if (patch.passingPercentage !== undefined) row.passing_percentage = patch.passingPercentage;
  if (patch.maxTabSwitches !== undefined) row.max_tab_switches = patch.maxTabSwitches;
  if (patch.plannedQuestions !== undefined) row.planned_questions = patch.plannedQuestions;
  if (patch.plannedMarks !== undefined) row.planned_marks = patch.plannedMarks;
  if (patch.shuffleQuestions !== undefined) row.shuffle_questions = patch.shuffleQuestions;
  if (patch.instructions !== undefined) row.instructions = patch.instructions;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.featured !== undefined) row.featured = patch.featured;
  if (patch.visibleOnLanding !== undefined) row.visible_on_landing = patch.visibleOnLanding;
  if (patch.resultsPublished !== undefined) row.results_published = patch.resultsPublished;
  if (patch.resultsGeneratedAt !== undefined)
    row.results_generated_at = patch.resultsGeneratedAt;

  let { data, error } = await sb
    .from("exams")
    .update(row)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (
    error &&
    (error.message.includes("planned_questions") ||
      error.message.includes("planned_marks") ||
      error.message.includes("prize_tiers"))
  ) {
    if (error.message.includes("prize_tiers")) delete row.prize_tiers;
    if (error.message.includes("planned_questions") || error.message.includes("planned_marks")) {
      delete row.planned_questions;
      delete row.planned_marks;
    }
    const retry = await sb
      .from("exams")
      .update(row)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (retry.error && retry.error.message.includes("prize_tiers")) {
      delete row.prize_tiers;
      const retry2 = await sb.from("exams").update(row).eq("id", id).select("*").maybeSingle();
      data = retry2.data;
      error = retry2.error;
    } else {
      data = retry.data;
      error = retry.error;
    }
  }
  if (error) throw new Error(error.message);
  return data ? mapExam(data) : null;
}

export async function deleteExam(id: string): Promise<boolean> {
  const sb = getSupabaseAdmin();
  const { error, count } = await sb.from("exams").delete({ count: "exact" }).eq("id", id);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

export async function listQuestions(examId?: string): Promise<Question[]> {
  const sb = getSupabaseAdmin();
  let query = sb.from("questions").select("*").order("question_order", { ascending: true });
  if (examId) query = query.eq("exam_id", examId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapQuestion);
}

/**
 * Lightweight count & total-marks lookup without fetching question text or answer keys.
 */
export async function listQuestionStatsByExam(
  examIds: string[]
): Promise<Map<string, { count: number; totalMarks: number }>> {
  const stats = new Map<string, { count: number; totalMarks: number }>();
  if (examIds.length === 0) return stats;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("questions")
    .select("exam_id, marks")
    .in("exam_id", examIds);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    const id = String(row.exam_id);
    const current = stats.get(id) ?? { count: 0, totalMarks: 0 };
    current.count += 1;
    current.totalMarks += Number(row.marks ?? 0);
    stats.set(id, current);
  }
  return stats;
}

/**
 * Fast exact student count using HEAD query (transfers zero profile rows).
 */
export async function countStudents(): Promise<number> {
  const sb = getSupabaseAdmin();
  const { count, error } = await sb
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "student");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/**
 * Lightweight registration stats for public/landing counts without fetching PII or paths.
 */
export async function listRegistrationStats(): Promise<
  { examId: string; status: string }[]
> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from("registrations").select("exam_id, status");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    examId: String(row.exam_id),
    status: String(row.status),
  }));
}

/**
 * Lightweight Rank #1 topper lookup without transferring large breakdown JSONB columns.
 */
export async function listToppersByExam(
  examIds: string[]
): Promise<
  Map<
    string,
    { studentName: string; college: string; score: number; totalMarks: number }
  >
> {
  const map = new Map<
    string,
    { studentName: string; college: string; score: number; totalMarks: number }
  >();
  if (examIds.length === 0) return map;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("exam_results")
    .select("exam_id, student_name, college, score, total_marks")
    .eq("rank", 1)
    .in("exam_id", examIds);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    const id = String(row.exam_id);
    if (!map.has(id)) {
      map.set(id, {
        studentName: String(row.student_name ?? ""),
        college: String(row.college ?? ""),
        score: Number(row.score ?? 0),
        totalMarks: Number(row.total_marks ?? 0),
      });
    }
  }
  return map;
}

export interface PublicLeaderboardEntry {
  rank: number;
  studentName: string;
  college: string;
  score: number;
  totalMarks: number;
  accuracy: number;
  timeTakenSeconds: number;
}

/**
 * Lightweight public Top-N leaderboard per published exam (no PII or answer breakdown transferred).
 */
export async function listTopResultsByExam(
  examIds: string[],
  limitPerExam = 5
): Promise<Map<string, PublicLeaderboardEntry[]>> {
  const map = new Map<string, PublicLeaderboardEntry[]>();
  if (examIds.length === 0) return map;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("exam_results")
    .select("exam_id, rank, student_name, college, score, total_marks, accuracy, time_taken_seconds")
    .in("exam_id", examIds)
    .lte("rank", limitPerExam)
    .order("rank", { ascending: true });
  if (error) throw new Error(error.message);

  for (const row of data ?? []) {
    const id = String(row.exam_id);
    const list = map.get(id) ?? [];
    if (list.length < limitPerExam) {
      list.push({
        rank: Number(row.rank ?? list.length + 1),
        studentName: String(row.student_name ?? "Student"),
        college: String(row.college ?? "—"),
        score: Number(row.score ?? 0),
        totalMarks: Number(row.total_marks ?? 0),
        accuracy: Number(row.accuracy ?? 0),
        timeTakenSeconds: Number(row.time_taken_seconds ?? 0),
      });
      map.set(id, list);
    }
  }
  return map;
}

export async function addQuestions(
  examId: string,
  items: {
    text: string;
    options: Record<OptionKey, string>;
    correctOption: OptionKey;
    marks: number;
    explanation?: string;
    imageUrl?: string;
    textHi?: string;
    optionsHi?: Partial<Record<OptionKey, string>>;
    explanationHi?: string;
  }[]
): Promise<Question[]> {
  const sb = getSupabaseAdmin();
  const existing = await listQuestions(examId);
  let order = existing.reduce((max, q) => Math.max(max, q.order), 0);
  const rows: Record<string, unknown>[] = items.map((item) => {
    order += 1;
    return {
      exam_id: examId,
      question_order: order,
      text: item.text,
      option_a: item.options.A,
      option_b: item.options.B,
      option_c: item.options.C,
      option_d: item.options.D,
      correct_option: item.correctOption,
      marks: item.marks,
      explanation: item.explanation || null,
      image_url: item.imageUrl?.trim() || null,
      text_hi: item.textHi?.trim() || null,
      option_a_hi: item.optionsHi?.A?.trim() || null,
      option_b_hi: item.optionsHi?.B?.trim() || null,
      option_c_hi: item.optionsHi?.C?.trim() || null,
      option_d_hi: item.optionsHi?.D?.trim() || null,
      explanation_hi: item.explanationHi?.trim() || null,
    };
  });
  let { data, error } = await sb.from("questions").insert(rows).select("*");
  const optionalCols = [
    "image_url",
    "text_hi",
    "option_a_hi",
    "option_b_hi",
    "option_c_hi",
    "option_d_hi",
    "explanation_hi",
  ];
  for (let attempt = 0; attempt < 3 && error; attempt++) {
    const msg = error.message ?? "";
    const hasMissingImage = msg.includes("image_url");
    const hasMissingHindi =
      msg.includes("text_hi") ||
      msg.includes("option_a_hi") ||
      msg.includes("option_b_hi") ||
      msg.includes("option_c_hi") ||
      msg.includes("option_d_hi") ||
      msg.includes("explanation_hi");
    if (!hasMissingImage && !hasMissingHindi) break;
    for (const r of rows) {
      if (hasMissingImage) delete r.image_url;
      if (hasMissingHindi) {
        for (const col of optionalCols.slice(1)) delete r[col];
      }
    }
    const retry = await sb.from("questions").insert(rows).select("*");
    data = retry.data;
    error = retry.error;
  }
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapQuestion);
}

export async function updateQuestion(
  examId: string,
  qId: string,
  patch: Partial<{
    text: string;
    options: Record<OptionKey, string>;
    correctOption: OptionKey;
    marks: number;
    explanation?: string;
    imageUrl?: string | null;
    textHi?: string | null;
    optionsHi?: Partial<Record<OptionKey, string>> | null;
    explanationHi?: string | null;
  }>
): Promise<Question | null> {
  const sb = getSupabaseAdmin();
  const row: Record<string, unknown> = {};
  if (patch.text !== undefined) row.text = patch.text;
  if (patch.options !== undefined) {
    row.option_a = patch.options.A;
    row.option_b = patch.options.B;
    row.option_c = patch.options.C;
    row.option_d = patch.options.D;
  }
  if (patch.correctOption !== undefined) row.correct_option = patch.correctOption;
  if (patch.marks !== undefined) row.marks = patch.marks;
  if (patch.explanation !== undefined) row.explanation = patch.explanation || null;
  if (patch.imageUrl !== undefined) row.image_url = patch.imageUrl?.trim() || null;
  if (patch.textHi !== undefined) row.text_hi = patch.textHi?.trim() || null;
  if (patch.optionsHi !== undefined) {
    row.option_a_hi = patch.optionsHi?.A?.trim() || null;
    row.option_b_hi = patch.optionsHi?.B?.trim() || null;
    row.option_c_hi = patch.optionsHi?.C?.trim() || null;
    row.option_d_hi = patch.optionsHi?.D?.trim() || null;
  }
  if (patch.explanationHi !== undefined) {
    row.explanation_hi = patch.explanationHi?.trim() || null;
  }

  let { data, error } = await sb
    .from("questions")
    .update(row)
    .eq("id", qId)
    .eq("exam_id", examId)
    .select("*")
    .maybeSingle();
  for (let attempt = 0; attempt < 3 && error; attempt++) {
    const msg = error.message ?? "";
    const hasMissingImage = msg.includes("image_url");
    const hasMissingHindi =
      msg.includes("text_hi") ||
      msg.includes("option_a_hi") ||
      msg.includes("option_b_hi") ||
      msg.includes("option_c_hi") ||
      msg.includes("option_d_hi") ||
      msg.includes("explanation_hi");
    if (!hasMissingImage && !hasMissingHindi) break;
    if (hasMissingImage) delete row.image_url;
    if (hasMissingHindi) {
      delete row.text_hi;
      delete row.option_a_hi;
      delete row.option_b_hi;
      delete row.option_c_hi;
      delete row.option_d_hi;
      delete row.explanation_hi;
    }
    const retry = await sb
      .from("questions")
      .update(row)
      .eq("id", qId)
      .eq("exam_id", examId)
      .select("*")
      .maybeSingle();
    data = retry.data;
    error = retry.error;
  }
  if (error) throw new Error(error.message);
  return data ? mapQuestion(data) : null;
}

export async function deleteQuestionAndRenumber(
  examId: string,
  qId: string
): Promise<boolean> {
  const sb = getSupabaseAdmin();
  const { error, count } = await sb
    .from("questions")
    .delete({ count: "exact" })
    .eq("id", qId)
    .eq("exam_id", examId);
  if (error) throw new Error(error.message);
  if ((count ?? 0) === 0) return false;

  const remaining = await listQuestions(examId);
  for (let i = 0; i < remaining.length; i++) {
    if (remaining[i].order !== i + 1) {
      await sb
        .from("questions")
        .update({ question_order: i + 1 })
        .eq("id", remaining[i].id);
    }
  }
  return true;
}

export async function deleteAllQuestions(examId: string): Promise<number> {
  const sb = getSupabaseAdmin();
  const { error, count } = await sb
    .from("questions")
    .delete({ count: "exact" })
    .eq("exam_id", examId);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function updateAllQuestionsMarks(
  examId: string,
  marks: number
): Promise<{ updatedCount: number; totalMarks: number }> {
  const sb = getSupabaseAdmin();
  const safeMarks = Number(marks);
  if (!Number.isFinite(safeMarks) || safeMarks <= 0 || safeMarks > 100) {
    throw new Error("Marks per question must be between 0.25 and 100.");
  }
  const { data, error } = await sb
    .from("questions")
    .update({ marks: safeMarks })
    .eq("exam_id", examId)
    .select("id");
  if (error) throw new Error(error.message);
  const updatedCount = data?.length ?? 0;
  return {
    updatedCount,
    totalMarks: Number((updatedCount * safeMarks).toFixed(2)),
  };
}

export async function copyQuestionsFromExam(
  sourceExamId: string,
  targetExamId: string,
  options?: {
    mode?: "append" | "replace";
    questionIds?: string[];
    marksOverride?: number;
  }
): Promise<Question[]> {
  if (sourceExamId === targetExamId) {
    throw new Error("Source and target exams must be different.");
  }

  const mode = options?.mode ?? "append";
  const sourceQuestions = await listQuestions(sourceExamId);
  const selected =
    options?.questionIds && options.questionIds.length > 0
      ? sourceQuestions.filter((q) => options.questionIds!.includes(q.id))
      : sourceQuestions;

  if (selected.length === 0) {
    throw new Error("No questions selected to copy.");
  }

  if (mode === "replace") {
    await deleteAllQuestions(targetExamId);
  }

  const override =
    options?.marksOverride !== undefined &&
    Number.isFinite(options.marksOverride) &&
    options.marksOverride > 0
      ? options.marksOverride
      : null;

  return addQuestions(
    targetExamId,
    selected.map((q) => ({
      text: q.text,
      options: q.options,
      correctOption: q.correctOption,
      marks: override ?? q.marks,
      explanation: q.explanation,
      imageUrl: q.imageUrl,
      textHi: q.textHi,
      optionsHi: q.optionsHi,
      explanationHi: q.explanationHi,
    }))
  );
}

export async function listRegistrations(filters?: {
  userId?: string;
  examId?: string;
}): Promise<Registration[]> {
  const sb = getSupabaseAdmin();
  let query = sb
    .from("registrations")
    .select("*")
    .order("updated_at", { ascending: false });
  if (filters?.userId) query = query.eq("user_id", filters.userId);
  if (filters?.examId) query = query.eq("exam_id", filters.examId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapRegistration);
}

export async function getRegistrationById(id: string): Promise<Registration | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("registrations")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapRegistration(data) : null;
}

export async function getRegistrationByRegNo(regNo: string): Promise<Registration | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("registrations")
    .select("*")
    .ilike("reg_no", regNo.trim())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapRegistration(data) : null;
}

export async function createRegistration(
  userId: string,
  examId: string,
  feeAmount: number,
  options?: {
    promoCodeId?: string;
    promoCode?: string;
    originalFee?: number;
    discountAmount?: number;
    autoApproveFree?: boolean;
  }
): Promise<Registration> {
  const sb = getSupabaseAdmin();
  const isAutoApproved = Boolean(options?.autoApproveFree) && feeAmount === 0;
  const payload: Record<string, unknown> = {
    reg_no: "", // Trigger trg_assign_reg_no auto-assigns EXM-YYYY-0001
    user_id: userId,
    exam_id: examId,
    fee_amount: feeAmount,
    status: isAutoApproved ? "APPROVED" : "AWAITING_SCREENSHOT",
    payment_confirmed: isAutoApproved,
  };
  if (isAutoApproved) {
    payload.reviewed_at = new Date().toISOString();
  }
  if (options?.promoCodeId) payload.promo_code_id = options.promoCodeId;
  if (options?.promoCode) payload.promo_code = options.promoCode.toUpperCase();
  if (options?.originalFee !== undefined) payload.original_fee = options.originalFee;
  if (options?.discountAmount !== undefined) payload.discount_amount = options.discountAmount;

  let { data, error } = await sb.from("registrations").insert(payload).select("*").single();
  if (
    error &&
    (error.message?.includes("promo_code") ||
      error.message?.includes("original_fee") ||
      error.message?.includes("discount_amount"))
  ) {
    delete payload.promo_code_id;
    delete payload.promo_code;
    delete payload.original_fee;
    delete payload.discount_amount;
    const retry = await sb.from("registrations").insert(payload).select("*").single();
    data = retry.data;
    error = retry.error;
  }
  if (error) throw new Error(error.message);
  return mapRegistration(data);
}

export async function updateRegistrationPayment(
  id: string,
  input: {
    utrNumber?: string;
    screenshotPath?: string | null;
    screenshotOriginalName?: string | null;
  }
): Promise<Registration> {
  const sb = getSupabaseAdmin();
  const { data: prev } = await sb
    .from("registrations")
    .select("screenshot_path")
    .eq("id", id)
    .maybeSingle();
  const oldPath = prev?.screenshot_path ? String(prev.screenshot_path) : null;

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    payment_confirmed: true,
    utr_number: input.utrNumber || null,
    status: "PENDING_APPROVAL",
    rejection_reason: null,
    updated_at: now,
  };
  if (input.screenshotPath) {
    patch.screenshot_path = input.screenshotPath;
    patch.screenshot_original_name = input.screenshotOriginalName ?? null;
    patch.screenshot_uploaded_at = now;
  }
  const { data, error } = await sb
    .from("registrations")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  if (input.screenshotPath && oldPath && oldPath !== input.screenshotPath) {
    await deleteScreenshot(oldPath);
  }
  return mapRegistration(data);
}

export async function moderateRegistration(
  id: string,
  status: "APPROVED" | "REJECTED",
  reviewedBy: string,
  rejectionReason?: string
): Promise<Registration | null> {
  const sb = getSupabaseAdmin();
  const { data: prev } = await sb
    .from("registrations")
    .select("screenshot_path")
    .eq("id", id)
    .maybeSingle();
  const oldPath = prev?.screenshot_path ? String(prev.screenshot_path) : null;

  const now = new Date().toISOString();
  const { data, error } = await sb
    .from("registrations")
    .update({
      status,
      screenshot_path: null,
      rejection_reason:
        status === "REJECTED"
          ? rejectionReason ||
            "Payment screenshot could not be verified. Please re-upload a clear screenshot."
          : null,
      reviewed_at: now,
      reviewed_by: reviewedBy,
      updated_at: now,
    })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (oldPath) {
    await deleteScreenshot(oldPath);
  }
  return data ? mapRegistration(data) : null;
}

export async function uploadScreenshot(
  userId: string,
  regNo: string,
  bytes: Buffer | Uint8Array,
  contentType: string,
  ext: string
): Promise<string> {
  const sb = getSupabaseAdmin();
  const safeReg = regNo.replace(/[^A-Z0-9-]/gi, "");
  const storagePath = `${userId}/${safeReg}-${Date.now()}.${ext}`;
  const payload = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);

  let { error } = await sb.storage
    .from(SCREENSHOT_BUCKET)
    .upload(storagePath, payload, { contentType, upsert: false });

  if (error && /bucket|not\s*found/i.test(error.message ?? "")) {
    // Auto-create private bucket if missing in Supabase Storage
    await sb.storage
      .createBucket(SCREENSHOT_BUCKET, { public: false })
      .catch(() => {});
    const retry = await sb.storage
      .from(SCREENSHOT_BUCKET)
      .upload(storagePath, payload, { contentType, upsert: false });
    error = retry.error;
  }

  if (error) {
    throw new Error(`Storage upload failed: ${error.message}`);
  }
  return storagePath;
}

export async function deleteScreenshot(storagePath: string): Promise<boolean> {
  const trimmed = storagePath?.trim();
  if (!trimmed) return false;
  try {
    const sb = getSupabaseAdmin();
    const { error } = await sb.storage.from(SCREENSHOT_BUCKET).remove([trimmed]);
    return !error;
  } catch {
    return false;
  }
}

export async function downloadScreenshot(
  storagePath: string
): Promise<{ data: ArrayBuffer; contentType: string } | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.storage.from(SCREENSHOT_BUCKET).download(storagePath);
  if (error || !data) return null;
  return {
    data: await data.arrayBuffer(),
    contentType: data.type || "image/png",
  };
}

export async function getViolationsMap(
  attemptIds: string[]
): Promise<Map<string, ViolationEvent[]>> {
  const map = new Map<string, ViolationEvent[]>();
  if (attemptIds.length === 0) return map;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("attempt_violations")
    .select("*")
    .in("attempt_id", attemptIds)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    const id = String(row.attempt_id);
    const list = map.get(id) ?? [];
    list.push(mapViolation(row));
    map.set(id, list);
  }
  return map;
}

export async function listAttempts(filters?: {
  examId?: string;
  userId?: string;
  includeViolations?: boolean;
}): Promise<ExamAttempt[]> {
  const sb = getSupabaseAdmin();
  let query = sb.from("exam_attempts").select("*");
  if (filters?.examId) query = query.eq("exam_id", filters.examId);
  if (filters?.userId) query = query.eq("user_id", filters.userId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  if (filters?.includeViolations === false) {
    return rows.map((r) => mapAttempt(r, []));
  }
  const vioMap = await getViolationsMap(rows.map((r) => String(r.id)));
  return rows.map((r) => mapAttempt(r, vioMap.get(String(r.id)) ?? []));
}

export async function getAttempt(
  examId: string,
  userId: string
): Promise<ExamAttempt | null> {
  const list = await listAttempts({ examId, userId });
  return list[0] ?? null;
}

export async function listResults(filters?: {
  examId?: string;
  userId?: string;
}): Promise<ExamResult[]> {
  const sb = getSupabaseAdmin();
  let query = sb.from("exam_results").select("*").order("rank", { ascending: true });
  if (filters?.examId) query = query.eq("exam_id", filters.examId);
  if (filters?.userId) query = query.eq("user_id", filters.userId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapResult);
}

export async function gradeExamAndSaveResultsInDb(examId: string): Promise<ExamResult[]> {
  const sb = getSupabaseAdmin();
  const exam = await getExamById(examId);
  if (!exam) throw new Error("Exam not found");

  // Fast path: grade inside PostgreSQL RPC (<100ms even for 1,000+ students!)
  try {
    const { error: rpcErr } = await sb.rpc("generate_exam_results", {
      p_exam_id: examId,
    });
    if (!rpcErr) {
      return listResults({ examId });
    }
  } catch {
    // Fall back gracefully to TypeScript grader if RPC is missing or restricted
  }

  const examQuestions = await listQuestions(examId);
  const attempts = await listAttempts({ examId });
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Auto-finalize any expired IN_PROGRESS attempts
  for (const attempt of attempts) {
    if (
      attempt.status === "IN_PROGRESS" &&
      new Date(attempt.expiresAt).getTime() <= nowMs
    ) {
      attempt.status = "AUTO_SUBMITTED_TIME";
      attempt.submittedAt = attempt.expiresAt;
      await sb
        .from("exam_attempts")
        .update({ status: "AUTO_SUBMITTED_TIME", submitted_at: attempt.expiresAt })
        .eq("id", attempt.id);
    }
  }

  const submittedAttempts = attempts.filter((a) => a.status !== "IN_PROGRESS");
  const users = await listUsers();
  const userMap = new Map(users.map((u) => [u.id, u]));
  const totalMarks = examQuestions.reduce((sum, q) => sum + q.marks, 0);

  const rawRows = submittedAttempts.map((attempt) => {
    const user = userMap.get(attempt.userId);
    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;
    let score = 0;

    const breakdown = examQuestions.map((q, idx) => {
      const selected = attempt.answers[q.id] ?? null;
      const isUnanswered = !selected;
      const isCorrect = !isUnanswered && selected === q.correctOption;
      let marksAwarded = 0;

      if (isUnanswered) {
        unansweredCount += 1;
      } else if (isCorrect) {
        correctCount += 1;
        marksAwarded = q.marks;
        score += q.marks;
      } else {
        wrongCount += 1;
        marksAwarded = -exam.negativeMarks;
        score -= exam.negativeMarks;
      }

      return {
        questionId: q.id,
        order: idx + 1,
        text: q.text,
        options: q.options,
        selectedOption: selected,
        correctOption: q.correctOption,
        isCorrect,
        isUnanswered,
        marksAwarded: Number(marksAwarded.toFixed(2)),
        maxMarks: q.marks,
        explanation: q.explanation,
        ...(q.imageUrl ? { imageUrl: q.imageUrl } : {}),
        ...(q.textHi ? { textHi: q.textHi } : {}),
        ...(q.optionsHi ? { optionsHi: q.optionsHi } : {}),
        ...(q.explanationHi ? { explanationHi: q.explanationHi } : {}),
      };
    });

    const roundedScore = Number(score.toFixed(2));
    const percentage =
      totalMarks > 0 ? Number(((Math.max(0, roundedScore) / totalMarks) * 100).toFixed(2)) : 0;
    const attemptedCount = correctCount + wrongCount;
    const accuracy =
      attemptedCount > 0 ? Number(((correctCount / attemptedCount) * 100).toFixed(2)) : 0;
    const startMs = new Date(attempt.startedAt).getTime();
    const endMs = attempt.submittedAt ? new Date(attempt.submittedAt).getTime() : nowMs;
    const timeTakenSeconds = Math.max(1, Math.floor((endMs - startMs) / 1000));

    return {
      exam_id: examId,
      attempt_id: attempt.id,
      user_id: attempt.userId,
      registration_id: attempt.registrationId,
      reg_no: attempt.regNo,
      student_name: user?.name ?? "Unknown Student",
      college: user?.college ?? "—",
      course: [user?.course, user?.branch].filter(Boolean).join(" • ") || "—",
      email: user?.email ?? "",
      mobile: user?.mobile ?? "",
      total_questions: examQuestions.length,
      correct_count: correctCount,
      wrong_count: wrongCount,
      unanswered_count: unansweredCount,
      score: roundedScore,
      total_marks: totalMarks,
      percentage,
      accuracy,
      passed: percentage >= exam.passingPercentage,
      rank: 0,
      total_participants: submittedAttempts.length,
      time_taken_seconds: timeTakenSeconds,
      attempt_status: attempt.status,
      tab_switch_count: attempt.tabSwitchCount,
      violation_count: attempt.violations.length,
      breakdown,
      generated_at: nowIso,
    };
  });

  rawRows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.time_taken_seconds !== b.time_taken_seconds)
      return a.time_taken_seconds - b.time_taken_seconds;
    return a.violation_count - b.violation_count;
  });

  rawRows.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  // Replace results cleanly for this exam (leaving all other exams untouched)
  const delRes = await sb.from("exam_results").delete().eq("exam_id", examId);
  if (delRes.error) throw new Error(delRes.error.message);

  if (rawRows.length > 0) {
    const insRes = await sb.from("exam_results").insert(rawRows).select("*");
    if (insRes.error) throw new Error(insRes.error.message);
    await updateExam(examId, { resultsGeneratedAt: nowIso });
    return (insRes.data ?? []).map(mapResult);
  }

  await updateExam(examId, { resultsGeneratedAt: nowIso });
  return [];
}

// ============================================================================
// CONTACT US MESSAGES (Admin Inbox)
// ============================================================================

export async function listContactMessages(): Promise<ContactMessage[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("contact_messages")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    // Gracefully return empty if migration hasn't been executed yet
    if (error.message?.includes("contact_messages") || error.code === "42P01") {
      return [];
    }
    throw new Error(error.message);
  }
  return (data ?? []).map(mapContactMessage);
}

export async function countNewContactMessages(): Promise<number> {
  const sb = getSupabaseAdmin();
  const { count, error } = await sb
    .from("contact_messages")
    .select("id", { count: "exact", head: true })
    .eq("status", "NEW");
  if (error) {
    if (error.message?.includes("contact_messages") || error.code === "42P01") {
      return 0;
    }
    return 0;
  }
  return count ?? 0;
}

export async function createContactMessage(input: {
  userId?: string;
  name: string;
  replyContact: string;
  regNo?: string;
  category: string;
  subject: string;
  message: string;
}): Promise<ContactMessage> {
  const sb = getSupabaseAdmin();
  const shortCode = Math.random().toString(36).slice(2, 6).toUpperCase();
  const year = new Date().getFullYear();
  const ticketId = `SUP-${year}-${shortCode}${Date.now().toString().slice(-3)}`;

  const payload: Record<string, unknown> = {
    ticket_id: ticketId,
    name: input.name,
    reply_contact: input.replyContact,
    reg_no: input.regNo || null,
    category: input.category,
    subject: input.subject,
    message: input.message,
    status: "NEW",
  };
  if (input.userId) payload.user_id = input.userId;

  let res = await sb.from("contact_messages").insert(payload).select("*").single();
  // Graceful fallback if optional user_id migration hasn't run yet
  if (res.error && res.error.message?.includes("user_id")) {
    delete payload.user_id;
    res = await sb.from("contact_messages").insert(payload).select("*").single();
  }
  if (res.error) throw new Error(res.error.message);
  return mapContactMessage(res.data);
}

export async function listContactMessagesByUser(userId: string): Promise<ContactMessage[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("contact_messages")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) {
    if (
      error.message?.includes("contact_messages") ||
      error.message?.includes("user_id") ||
      error.code === "42P01"
    ) {
      return [];
    }
    throw new Error(error.message);
  }
  return (data ?? []).map(mapContactMessage);
}

export async function getContactMessageByTicket(
  ticketId: string,
  replyContact: string
): Promise<ContactMessage | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("contact_messages")
    .select("*")
    .ilike("ticket_id", ticketId.trim())
    .maybeSingle();
  if (error) {
    if (error.message?.includes("contact_messages") || error.code === "42P01") {
      return null;
    }
    throw new Error(error.message);
  }
  if (!data) return null;

  const stored = String(data.reply_contact ?? "").trim().toLowerCase();
  const input = replyContact.trim().toLowerCase();
  const storedDigits = stored.replace(/\D/g, "");
  const inputDigits = input.replace(/\D/g, "");

  const exactMatch = stored === input;
  const phoneSuffixMatch =
    storedDigits.length >= 6 &&
    inputDigits.length >= 6 &&
    storedDigits.slice(-10) === inputDigits.slice(-10);

  if (!exactMatch && !phoneSuffixMatch) return null;
  return mapContactMessage(data);
}

export async function updateContactMessage(
  id: string,
  patch: { status?: ContactMessageStatus; adminNote?: string; adminReply?: string }
): Promise<ContactMessage | null> {
  const sb = getSupabaseAdmin();
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.adminNote !== undefined) row.admin_note = patch.adminNote;
  if (patch.adminReply !== undefined) {
    row.admin_reply = patch.adminReply;
    row.replied_at = patch.adminReply.trim().length > 0 ? new Date().toISOString() : null;
  }

  let res = await sb
    .from("contact_messages")
    .update(row)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (
    res.error &&
    (res.error.message?.includes("admin_reply") || res.error.message?.includes("replied_at"))
  ) {
    delete row.admin_reply;
    delete row.replied_at;
    res = await sb.from("contact_messages").update(row).eq("id", id).select("*").maybeSingle();
  }
  if (res.error) throw new Error(res.error.message);
  return res.data ? mapContactMessage(res.data) : null;
}

export async function deleteContactMessage(id: string): Promise<boolean> {
  const sb = getSupabaseAdmin();
  const { error, count } = await sb
    .from("contact_messages")
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

// ============================================================================
// ADMIN-CONTROLLED SAMPLE LEADERBOARDS
// ============================================================================

export async function listSampleLeaderboards(): Promise<SampleLeaderboard[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("sample_leaderboards")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) {
    if (error.message?.includes("sample_leaderboards") || error.code === "42P01") {
      return [];
    }
    throw new Error(error.message);
  }
  return (data ?? []).map(mapSampleLeaderboard);
}

export async function createSampleLeaderboard(input: {
  examId?: string | null;
  examCode: string;
  examTitle: string;
  examCategory: string;
  examDate?: string | null;
  durationMinutes: number;
  totalMarks: number;
  visible: boolean;
  entries: SampleLeaderboardEntry[];
}): Promise<SampleLeaderboard> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("sample_leaderboards")
    .insert({
      exam_id: input.examId || null,
      exam_code: input.examCode.toUpperCase(),
      exam_title: input.examTitle,
      exam_category: input.examCategory,
      exam_date: input.examDate || null,
      duration_minutes: input.durationMinutes,
      total_marks: input.totalMarks,
      visible: input.visible,
      entries: input.entries,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return mapSampleLeaderboard(data);
}

export async function updateSampleLeaderboard(
  id: string,
  patch: Partial<{
    examId: string | null;
    examCode: string;
    examTitle: string;
    examCategory: string;
    examDate: string | null;
    durationMinutes: number;
    totalMarks: number;
    visible: boolean;
    entries: SampleLeaderboardEntry[];
  }>
): Promise<SampleLeaderboard | null> {
  const sb = getSupabaseAdmin();
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.examId !== undefined) row.exam_id = patch.examId || null;
  if (patch.examCode !== undefined) row.exam_code = patch.examCode.toUpperCase();
  if (patch.examTitle !== undefined) row.exam_title = patch.examTitle;
  if (patch.examCategory !== undefined) row.exam_category = patch.examCategory;
  if (patch.examDate !== undefined) row.exam_date = patch.examDate || null;
  if (patch.durationMinutes !== undefined) row.duration_minutes = patch.durationMinutes;
  if (patch.totalMarks !== undefined) row.total_marks = patch.totalMarks;
  if (patch.visible !== undefined) row.visible = patch.visible;
  if (patch.entries !== undefined) row.entries = patch.entries;

  const { data, error } = await sb
    .from("sample_leaderboards")
    .update(row)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapSampleLeaderboard(data) : null;
}

export async function deleteSampleLeaderboard(id: string): Promise<boolean> {
  const sb = getSupabaseAdmin();
  const { error, count } = await sb
    .from("sample_leaderboards")
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

// ============================================================================
// PROMO CODES (DISCOUNTS, 100% DIRECT ENROLL, AUTO-EXPIRY)
// ============================================================================

export function calculatePromoDiscount(
  originalFee: number,
  discountPercent: number
): { originalFee: number; discountAmount: number; finalFee: number; isFree: boolean } {
  const safeOriginal = Math.max(0, Number(originalFee) || 0);
  const safePct = Math.max(0, Math.min(100, Number(discountPercent) || 0));
  if (safePct >= 100) {
    return {
      originalFee: safeOriginal,
      discountAmount: safeOriginal,
      finalFee: 0,
      isFree: true,
    };
  }
  const discountAmount = Math.min(
    safeOriginal,
    Number(((safeOriginal * safePct) / 100).toFixed(2))
  );
  const finalFee = Math.max(0, Number((safeOriginal - discountAmount).toFixed(2)));
  return {
    originalFee: safeOriginal,
    discountAmount,
    finalFee,
    isFree: finalFee === 0,
  };
}

export async function listPromoCodes(): Promise<PromoCode[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("promo_codes")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    if (error.message?.includes("promo_codes") || error.code === "42P01") {
      return [];
    }
    throw new Error(error.message);
  }
  return (data ?? []).map(mapPromoCode);
}

export async function getPromoCodeByCode(rawCode: string): Promise<PromoCode | null> {
  const clean = rawCode.trim().toUpperCase();
  if (!clean) return null;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("promo_codes")
    .select("*")
    .eq("code", clean)
    .maybeSingle();
  if (error) {
    if (error.message?.includes("promo_codes") || error.code === "42P01") {
      return null;
    }
    throw new Error(error.message);
  }
  return data ? mapPromoCode(data) : null;
}

export function validatePromoEligibility(
  promo: PromoCode | null,
  examId: string
): { ok: true; promo: PromoCode } | { ok: false; error: string } {
  if (!promo) {
    return { ok: false, error: "Invalid promo code. Please check the spelling and try again." };
  }
  if (!promo.isActive) {
    return { ok: false, error: "This promo code has been disabled by the administrator." };
  }
  if (promo.examId && promo.examId !== examId) {
    return { ok: false, error: "This promo code is not valid for the selected exam." };
  }
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() <= Date.now()) {
    return { ok: false, error: "This promo code has expired." };
  }
  if (promo.maxUses !== null && promo.maxUses !== undefined && promo.usedCount >= promo.maxUses) {
    return { ok: false, error: "This promo code has reached its maximum usage limit." };
  }
  return { ok: true, promo };
}

/**
 * Safely increments used_count using an optimistic conditional UPDATE so concurrent
 * requests cannot exceed max_uses.
 */
export async function claimPromoCodeUse(promo: PromoCode): Promise<boolean> {
  const sb = getSupabaseAdmin();
  for (let attempt = 0; attempt < 3; attempt++) {
    const fresh = await getPromoCodeByCode(promo.code);
    if (!fresh) return false;
    const check = validatePromoEligibility(fresh, fresh.examId ?? "");
    if (!check.ok && fresh.examId) {
      // Only check non-exam rules here
      if (!fresh.isActive) return false;
      if (fresh.expiresAt && new Date(fresh.expiresAt).getTime() <= Date.now()) return false;
      if (fresh.maxUses !== null && fresh.maxUses !== undefined && fresh.usedCount >= fresh.maxUses) {
        return false;
      }
    }
    if (!fresh.isActive) return false;
    if (fresh.expiresAt && new Date(fresh.expiresAt).getTime() <= Date.now()) return false;
    if (fresh.maxUses !== null && fresh.maxUses !== undefined && fresh.usedCount >= fresh.maxUses) {
      return false;
    }

    const { data, error } = await sb
      .from("promo_codes")
      .update({ used_count: fresh.usedCount + 1, updated_at: new Date().toISOString() })
      .eq("id", fresh.id)
      .eq("used_count", fresh.usedCount)
      .eq("is_active", true)
      .select("id")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (data) return true;
  }
  return false;
}

export async function releasePromoCodeUse(promoId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  const { data } = await sb
    .from("promo_codes")
    .select("used_count")
    .eq("id", promoId)
    .maybeSingle();
  if (!data) return;
  const nextCount = Math.max(0, Number(data.used_count ?? 0) - 1);
  await sb
    .from("promo_codes")
    .update({ used_count: nextCount, updated_at: new Date().toISOString() })
    .eq("id", promoId);
}

export async function createPromoCode(input: {
  code: string;
  examId?: string | null;
  discountPercent: number;
  maxUses?: number | null;
  expiresAt?: string | null;
  isActive: boolean;
  description?: string | null;
}): Promise<PromoCode> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("promo_codes")
    .insert({
      code: input.code.trim().toUpperCase(),
      exam_id: input.examId || null,
      discount_percent: input.discountPercent,
      max_uses: input.maxUses ?? null,
      used_count: 0,
      expires_at: input.expiresAt || null,
      is_active: input.isActive,
      description: input.description?.trim() || null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return mapPromoCode(data);
}

export async function updatePromoCode(
  id: string,
  patch: Partial<{
    code: string;
    examId: string | null;
    discountPercent: number;
    maxUses: number | null;
    expiresAt: string | null;
    isActive: boolean;
    description: string | null;
  }>
): Promise<PromoCode | null> {
  const sb = getSupabaseAdmin();
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.code !== undefined) row.code = patch.code.trim().toUpperCase();
  if (patch.examId !== undefined) row.exam_id = patch.examId || null;
  if (patch.discountPercent !== undefined) row.discount_percent = patch.discountPercent;
  if (patch.maxUses !== undefined) row.max_uses = patch.maxUses;
  if (patch.expiresAt !== undefined) row.expires_at = patch.expiresAt;
  if (patch.isActive !== undefined) row.is_active = patch.isActive;
  if (patch.description !== undefined) row.description = patch.description?.trim() || null;

  const { data, error } = await sb
    .from("promo_codes")
    .update(row)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapPromoCode(data) : null;
}

export async function deletePromoCode(id: string): Promise<boolean> {
  const sb = getSupabaseAdmin();
  const { error, count } = await sb
    .from("promo_codes")
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

export async function applyPromoToRegistration(
  regId: string,
  update: {
    promoCodeId: string;
    promoCode: string;
    originalFee: number;
    discountAmount: number;
    finalFee: number;
    autoApproveFree: boolean;
  }
): Promise<Registration | null> {
  const sb = getSupabaseAdmin();
  const row: Record<string, unknown> = {
    promo_code_id: update.promoCodeId,
    promo_code: update.promoCode.toUpperCase(),
    original_fee: update.originalFee,
    discount_amount: update.discountAmount,
    fee_amount: update.finalFee,
    updated_at: new Date().toISOString(),
  };
  if (update.autoApproveFree && update.finalFee === 0) {
    row.status = "APPROVED";
    row.payment_confirmed = true;
    row.reviewed_at = new Date().toISOString();
    row.rejection_reason = null;
  }
  const { data, error } = await sb
    .from("registrations")
    .update(row)
    .eq("id", regId)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapRegistration(data) : null;
}
