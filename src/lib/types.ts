export type UserRole = "admin" | "teacher" | "student";

export type RegistrationStatus =
  | "AWAITING_SCREENSHOT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED";

export type ExamStatus = "UPCOMING" | "LIVE" | "COMPLETED" | "ARCHIVED";

export type OptionKey = "A" | "B" | "C" | "D";

export type ViolationType =
  | "TAB_SWITCH"
  | "WINDOW_BLUR"
  | "FULLSCREEN_EXIT"
  | "SHORTCUT_BLOCKED"
  | "CONTEXT_MENU"
  | "COPY_PASTE"
  | "SPLIT_SCREEN"
  | "DEVTOOLS_DETECTED";

export interface SiteSettings {
  siteName: string;
  tagline: string;
  announcement: string;
  heroTitle: string;
  heroSubtitle: string;
  topperPrizeAmount: number;
  prizeDescription: string;
  upiId: string;
  upiPayeeName: string;
  upiNotePrefix: string;
  upiAmountMode?: "EXAM_AUTO" | "CUSTOM";
  upiCustomAmount?: number;
  contactEmail: string;
  contactPhone: string;
  defaultMaxTabSwitches: number;
  minRedemptionAmount?: number;
  maxRedemptionAmount?: number;
  maxDailyRedemptions?: number;
  upiChangeCooldownHours?: number;
  rules: string[];
  updatedAt: string;
}

export interface User {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  mobile: string;
  passwordHash: string;
  // College student profile fields
  dob?: string;
  gender?: string;
  college?: string;
  course?: string;
  branch?: string;
  yearSemester?: string;
  rollNo?: string;
  city?: string;
  state?: string;
  payoutUpiId?: string;
  payoutUpiHolder?: string;
  payoutUpiUpdatedAt?: string;
  // Teacher profile fields (created only by admin)
  subjectSpecialty?: string;
  bio?: string;
  qualification?: string;
  experienceYears?: number;
  createdAt: string;
}

export type SafeUser = Omit<User, "passwordHash">;

export interface PrizeTier {
  rankFrom: number;
  rankTo: number;
  amount: number;
  label?: string;
}

export interface Exam {
  id: string;
  code: string;
  title: string;
  category: string;
  description: string;
  examDate: string; // ISO date or datetime string
  durationMinutes: number;
  fee: number;
  prizeAmount: number;
  prizeDetails: string;
  prizeTiers?: PrizeTier[];
  negativeMarks: number; // e.g., 0 or 0.25 or 1
  passingPercentage: number;
  maxTabSwitches: number;
  plannedQuestions?: number | null;
  plannedMarks?: number | null;
  shuffleQuestions: boolean;
  instructions: string[];
  status: ExamStatus;
  featured: boolean;
  visibleOnLanding: boolean;
  resultsPublished: boolean;
  resultsGeneratedAt?: string;
  broadcastMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicExam extends Exam {
  questionCount: number;
  totalMarks: number;
  registeredCount: number;
}

export interface Question {
  id: string;
  examId: string;
  text: string;
  options: Record<OptionKey, string>;
  correctOption: OptionKey;
  marks: number;
  explanation?: string;
  imageUrl?: string;
  textHi?: string;
  optionsHi?: Partial<Record<OptionKey, string>>;
  explanationHi?: string;
  order: number;
  createdAt: string;
}

export type SafeQuestion = Omit<Question, "correctOption" | "explanation" | "explanationHi">;

export interface PromoCode {
  id: string;
  code: string;
  examId?: string | null;
  discountPercent: number;
  maxUses?: number | null;
  usedCount: number;
  expiresAt?: string | null;
  isActive: boolean;
  description?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Registration {
  id: string;
  regNo: string; // e.g. EXM-2026-0001
  userId: string;
  examId: string;
  feeAmount: number;
  originalFee?: number;
  discountAmount?: number;
  promoCode?: string;
  promoCodeId?: string;
  walletAmountUsed?: number;
  status: RegistrationStatus;
  paymentConfirmed: boolean;
  utrNumber?: string;
  screenshotFilename?: string;
  screenshotOriginalName?: string;
  screenshotUploadedAt?: string;
  rejectionReason?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ViolationEvent {
  type: ViolationType;
  detail: string;
  timestamp: string;
}

export type AttemptStatus =
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "AUTO_SUBMITTED_TIME"
  | "AUTO_SUBMITTED_CHEAT";

export interface ExamAttempt {
  id: string;
  examId: string;
  userId: string;
  registrationId: string;
  regNo: string;
  questionOrder: string[];
  answers: Record<string, OptionKey | null>;
  markedForReview: string[];
  startedAt: string;
  expiresAt: string;
  submittedAt?: string;
  status: AttemptStatus;
  tabSwitchCount: number;
  violations: ViolationEvent[];
}

export interface QuestionReviewItem {
  questionId: string;
  order: number;
  text: string;
  options: Record<OptionKey, string>;
  selectedOption: OptionKey | null;
  correctOption: OptionKey;
  isCorrect: boolean;
  isUnanswered: boolean;
  marksAwarded: number;
  maxMarks: number;
  explanation?: string;
  imageUrl?: string;
  textHi?: string;
  optionsHi?: Partial<Record<OptionKey, string>>;
  explanationHi?: string;
}

export interface ExamResult {
  id: string;
  examId: string;
  attemptId: string;
  userId: string;
  registrationId: string;
  regNo: string;
  studentName: string;
  college: string;
  course: string;
  email: string;
  mobile: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  score: number;
  totalMarks: number;
  percentage: number;
  accuracy: number;
  passed: boolean;
  rank: number;
  totalParticipants: number;
  timeTakenSeconds: number;
  attemptStatus: AttemptStatus;
  tabSwitchCount: number;
  violationCount: number;
  breakdown: QuestionReviewItem[];
  generatedAt: string;
}

export type ContactMessageStatus = "NEW" | "IN_REVIEW" | "RESOLVED";

export interface ContactMessage {
  id: string;
  ticketId: string;
  userId?: string;
  name: string;
  replyContact: string;
  regNo?: string;
  category: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  adminReply?: string;
  repliedAt?: string;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SampleLeaderboardEntry {
  rank: number;
  studentName: string;
  college: string;
  course?: string;
  score: number;
  totalMarks: number;
  accuracy: number;
  timeTakenSeconds: number;
}

export interface SampleLeaderboard {
  id: string;
  examId?: string | null;
  examCode: string;
  examTitle: string;
  examCategory: string;
  examDate?: string | null;
  durationMinutes: number;
  totalMarks: number;
  visible: boolean;
  entries: SampleLeaderboardEntry[];
  createdAt: string;
  updatedAt: string;
}

export type WalletTxnType = "CREDIT" | "DEBIT";
export type WalletTxnSource =
  | "EXAM_WIN"
  | "WITHDRAWAL"
  | "ADMIN_ADJUST"
  | "TOPUP"
  | "EXAM_FEE"
  | "COURSE_FEE"
  | "REFERRAL_BONUS";
export type WithdrawalStatus = "PENDING" | "APPROVED" | "REJECTED";
export type WalletTopupStatus =
  | "AWAITING_SCREENSHOT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED";

export interface WalletTopupRequest {
  id: string;
  requestNo: string;
  userId: string;
  amount: number;
  status: WalletTopupStatus;
  utrNumber?: string | null;
  screenshotFilename?: string | null;
  screenshotOriginalName?: string | null;
  screenshotUploadedAt?: string | null;
  rejectionReason?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  payment?: {
    upiPayeeName: string;
    amount: number;
    note: string;
    qrDataUrl: string;
  } | null;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: WalletTxnType;
  source: WalletTxnSource;
  amount: number;
  description: string;
  examId?: string | null;
  withdrawalRequestId?: string | null;
  referenceKey?: string | null;
  createdBy?: string | null;
  createdAt: string;
}

export interface WithdrawalRequest {
  id: string;
  requestNo: string;
  userId: string;
  amount: number;
  upiId: string;
  accountHolderName?: string | null;
  status: WithdrawalStatus;
  payoutUtr?: string | null;
  adminNote?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RedemptionLimits {
  minAmount: number;
  maxAmount: number;
  maxDailyRequests: number; // 0 = unlimited
  upiChangeCooldownHours: number; // 0 = no cooldown
}

export interface SavedPayoutUpi {
  upiId: string | null;
  accountHolderName: string | null;
  updatedAt: string | null;
  canChange: boolean;
  nextChangeAt: string | null;
}

export interface UtrConflictEntry {
  kind: "EXAM" | "TOPUP";
  id: string;
  refNo: string;
  studentName: string;
  amount: number;
  status: string;
  createdAt: string;
}

export interface WalletSummary {
  tableReady: boolean;
  topupsReady?: boolean;
  totalWon: number;
  totalTopups?: number;
  totalSpentOnExams?: number;
  totalCredited: number;
  totalWithdrawn: number;
  totalDebited: number;
  pendingWithdrawal: number;
  settledBalance: number;
  availableBalance: number;
  todayWithdrawalCount?: number;
  limits?: RedemptionLimits;
  savedPayoutUpi?: SavedPayoutUpi;
  transactions: WalletTransaction[];
  withdrawals: WithdrawalRequest[];
  topups?: WalletTopupRequest[];
}

export type LiveClassStatus = "SCHEDULED" | "LIVE" | "ENDED";
export type CourseStatus = "UPCOMING" | "ACTIVE" | "COMPLETED" | "ARCHIVED";

export interface CourseAnnouncement {
  id: string;
  courseId: string;
  authorId?: string | null;
  authorName: string;
  authorRole: UserRole;
  title: string;
  message: string;
  pinned: boolean;
  createdAt: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  subject: string;
  description?: string | null;
  announcement?: string | null;
  teacherId?: string | null;
  teacherName?: string;
  teacherSubject?: string;
  teacherQualification?: string;
  dailyAutoStartEnabled: boolean;
  dailyStartTime: string; // HH:MM (24h IST)
  durationMinutes: number;
  activeDays: number[]; // 0=Sun..6=Sat
  maxStudents: number;
  fee: number;
  bannerImageUrl?: string | null;
  startDate?: string | null;
  registrationStartDate?: string | null;
  registrationEndDate?: string | null;
  status: CourseStatus;
  visibleToStudents: boolean;
  createdAt: string;
  updatedAt: string;
  announcements?: CourseAnnouncement[];
  activeLiveClassId?: string | null;
  activeLiveClassStatus?: LiveClassStatus | null;
  enrollmentCount?: number;
  myEnrollment?: CourseEnrollment | null;
}

export type CourseResourceKind = "REPLAY" | "NOTES";

export interface CourseResource {
  id: string;
  courseId: string;
  liveClassId?: string | null;
  kind: CourseResourceKind;
  title: string;
  url: string;
  notes?: string | null;
  isFreePreview?: boolean;
  createdBy?: string | null;
  createdAt: string;
}

export interface CourseEnrollment {
  id: string;
  enrollmentNo: string;
  courseId: string;
  userId: string;
  originalFee: number;
  discountAmount?: number;
  promoCode?: string | null;
  walletAmountUsed: number;
  feeAmount: number;
  status: RegistrationStatus;
  paymentConfirmed: boolean;
  utrNumber?: string | null;
  screenshotFilename?: string | null;
  screenshotOriginalName?: string | null;
  screenshotUploadedAt?: string | null;
  rejectionReason?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  studentName?: string;
  studentEmail?: string;
  studentMobile?: string;
  studentCollege?: string;
  courseTitle?: string;
  courseCode?: string;
}

export interface LiveClass {
  id: string;
  title: string;
  subject: string;
  description?: string | null;
  roomCode: string;
  courseId?: string | null;
  courseTitle?: string;
  courseCode?: string;
  courseAnnouncement?: string | null;
  sessionDate?: string | null;
  autoStarted?: boolean;
  manuallyEnded?: boolean;
  teacherId: string;
  teacherName?: string;
  teacherSubject?: string;
  teacherQualification?: string;
  scheduledAt: string;
  durationMinutes: number;
  status: LiveClassStatus;
  maxStudents: number;
  isLocked?: boolean;
  startedAt?: string | null;
  endedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LiveClassAttendanceRow {
  id: string;
  classId: string;
  userId: string;
  studentName: string;
  studentEmail?: string;
  studentCollege?: string;
  joinedAt: string;
  lastSeenAt: string;
  leftAt?: string | null;
}

export interface Database {
  meta: {
    regSeq: number;
    seededAt: string;
  };
  settings: SiteSettings;
  users: User[];
  exams: Exam[];
  questions: Question[];
  registrations: Registration[];
  attempts: ExamAttempt[];
  results: ExamResult[];
}
