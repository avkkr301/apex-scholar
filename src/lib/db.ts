import crypto from "crypto";
import fs from "fs";
import path from "path";
import { hashPassword } from "./password";
import type { Database, Exam, Question, SafeUser, User } from "./types";

export const DATA_DIR = path.join(process.cwd(), "data");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");

let writeChain: Promise<unknown> = Promise.resolve();

function createInitialDb(): Database {
  const now = new Date().toISOString();
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword || adminPassword.length < 16) {
    throw new Error(
      "Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 16 characters) before initializing the database."
    );
  }

  const futureDays = (days: number, hour = 10) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };

  const adminId = "usr_admin_1";

  const exam1Id = "exm_aptitude_2027";
  const exam2Id = "exm_coding_2027";
  const exam3Id = "exm_gk_2027";

  const exams: Exam[] = [
    {
      id: exam1Id,
      code: "APT-2027",
      title: "All-India Engineering Aptitude Challenge",
      category: "Engineering & Quantitative",
      description:
        "National-level online competitive aptitude exam testing quantitative reasoning, data interpretation, logical puzzles, and analytical speed for college students.",
      examDate: futureDays(0, 18),
      durationMinutes: 20,
      fee: 199,
      prizeAmount: 10000,
      prizeDetails: "₹10,000 Cash Prize + Merit Certificate for Rank #1 Topper",
      negativeMarks: 0.25,
      passingPercentage: 40,
      maxTabSwitches: 3,
      shuffleQuestions: false,
      instructions: [
        "Exam runs strictly in Fullscreen Mode. Exiting fullscreen is recorded as a violation.",
        "Switching tabs, minimizing the browser, or opening Google/AI tools triggers an immediate strike.",
        "Copy, paste, right-click, printing, and DevTools shortcuts are disabled throughout the exam.",
        "After reaching the maximum allowed strikes, your exam is automatically submitted.",
        "The countdown timer is synced with the server and auto-submits when time expires.",
      ],
      status: "LIVE",
      featured: true,
      visibleOnLanding: true,
      resultsPublished: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: exam2Id,
      code: "COD-2027",
      title: "National Coding & Logic Olympiad",
      category: "Computer Science & Logic",
      description:
        "Compete against top BCA, B.Sc CS, and B.Tech minds across data structures, algorithms, time complexity, SQL, and core programming logic.",
      examDate: futureDays(7, 11),
      durationMinutes: 30,
      fee: 249,
      prizeAmount: 10000,
      prizeDetails: "₹10,000 Cash Prize + Gold Trophy & Verified Rank Card for Rank #1",
      negativeMarks: 0.5,
      passingPercentage: 45,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      instructions: [
        "Ensure a stable internet connection before launching the exam.",
        "Fullscreen mode is compulsory — no other tabs or windows may remain active.",
        "All answers auto-save on click. Negative marking of 0.5 applies for wrong answers.",
      ],
      status: "UPCOMING",
      featured: true,
      visibleOnLanding: true,
      resultsPublished: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: exam3Id,
      code: "GKR-2027",
      title: "General Knowledge & Reasoning Grand Prix",
      category: "GK & Verbal Reasoning",
      description:
        "A fast-paced scholarship contest covering current affairs, Indian polity, science fundamentals, and verbal/logical reasoning open to all college streams.",
      examDate: futureDays(14, 15),
      durationMinutes: 25,
      fee: 149,
      prizeAmount: 10000,
      prizeDetails: "₹10,000 Cash Prize for Overall Topper + Top 10 Merit Badges",
      negativeMarks: 0,
      passingPercentage: 40,
      maxTabSwitches: 3,
      shuffleQuestions: false,
      instructions: [
        "No negative marking in this exam — attempt all questions confidently.",
        "Zero-tolerance anti-cheat monitoring is active throughout the session.",
        "Results with full question-by-question answer keys are published after admin verification.",
      ],
      status: "UPCOMING",
      featured: true,
      visibleOnLanding: true,
      resultsPublished: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const questions: Question[] = [
    // Exam 1: Engineering Aptitude (8 real MCQs)
    {
      id: "q_apt_1",
      examId: exam1Id,
      order: 1,
      text: "A train 150 meters long passes a telegraph pole in 6 seconds. What is the speed of the train in km/h?",
      options: { A: "72 km/h", B: "80 km/h", C: "90 km/h", D: "108 km/h" },
      correctOption: "C",
      marks: 4,
      explanation: "Speed = 150 / 6 = 25 m/s. Converting to km/h: 25 × 18 / 5 = 90 km/h.",
      createdAt: now,
    },
    {
      id: "q_apt_2",
      examId: exam1Id,
      order: 2,
      text: "If 20% of a number equals 64, what is 35% of that same number?",
      options: { A: "96", B: "112", C: "120", D: "128" },
      correctOption: "B",
      marks: 4,
      explanation: "The number is 64 / 0.20 = 320. Then 35% of 320 = 112.",
      createdAt: now,
    },
    {
      id: "q_apt_3",
      examId: exam1Id,
      order: 3,
      text: "Find the next term in the series: 3, 9, 21, 45, 93, ?",
      options: { A: "179", B: "185", C: "189", D: "196" },
      correctOption: "C",
      marks: 4,
      explanation: "Each term follows (previous × 2) + 3: 93 × 2 + 3 = 189.",
      createdAt: now,
    },
    {
      id: "q_apt_4",
      examId: exam1Id,
      order: 4,
      text: "Pipe A fills a tank in 12 hours and Pipe B fills it in 18 hours. Working together, how long will they take to fill the tank?",
      options: { A: "6.5 hours", B: "7.2 hours", C: "7.5 hours", D: "8.0 hours" },
      correctOption: "B",
      marks: 4,
      explanation: "Combined rate = 1/12 + 1/18 = 5/36 tank/hour. Time = 36/5 = 7.2 hours.",
      createdAt: now,
    },
    {
      id: "q_apt_5",
      examId: exam1Id,
      order: 5,
      text: "The average of five consecutive odd numbers is 27. What is the largest of these numbers?",
      options: { A: "29", B: "31", C: "33", D: "35" },
      correctOption: "B",
      marks: 4,
      explanation: "The numbers are 23, 25, 27, 29, 31. The largest is 31.",
      createdAt: now,
    },
    {
      id: "q_apt_6",
      examId: exam1Id,
      order: 6,
      text: "A shopkeeper marks an item 40% above cost price and offers a 20% discount. What is his net profit percentage?",
      options: { A: "10%", B: "12%", C: "16%", D: "20%" },
      correctOption: "B",
      marks: 4,
      explanation: "CP = 100, MP = 140, SP = 140 × 0.80 = 112. Net profit = 12%.",
      createdAt: now,
    },
    {
      id: "q_apt_7",
      examId: exam1Id,
      order: 7,
      text: "Two fair six-sided dice are rolled simultaneously. What is the probability that the sum is exactly 9?",
      options: { A: "1/6", B: "1/8", C: "1/9", D: "5/36" },
      correctOption: "C",
      marks: 4,
      explanation: "Favorable pairs: (3,6), (4,5), (5,4), (6,3) → 4/36 = 1/9.",
      createdAt: now,
    },
    {
      id: "q_apt_8",
      examId: exam1Id,
      order: 8,
      text: "If log₁₀(x) = 3 and log₁₀(y) = 2, what is the value of log₁₀(x / y)?",
      options: { A: "1", B: "1.5", C: "5", D: "10" },
      correctOption: "A",
      marks: 4,
      explanation: "log₁₀(x / y) = log₁₀(x) − log₁₀(y) = 3 − 2 = 1.",
      createdAt: now,
    },

    // Exam 2: Coding & Logic (6 real MCQs)
    {
      id: "q_cod_1",
      examId: exam2Id,
      order: 1,
      text: "What is the worst-case time complexity of searching for an element in a balanced Binary Search Tree (BST) with n nodes?",
      options: { A: "O(1)", B: "O(log n)", C: "O(n)", D: "O(n log n)" },
      correctOption: "B",
      marks: 4,
      explanation: "A balanced BST maintains height O(log n), so lookup takes O(log n) worst-case time.",
      createdAt: now,
    },
    {
      id: "q_cod_2",
      examId: exam2Id,
      order: 2,
      text: "Which data structure operates strictly on the LIFO (Last In, First Out) principle?",
      options: { A: "Queue", B: "Stack", C: "Heap", D: "Linked List" },
      correctOption: "B",
      marks: 4,
      explanation: "Stacks push and pop elements from the top, following LIFO.",
      createdAt: now,
    },
    {
      id: "q_cod_3",
      examId: exam2Id,
      order: 3,
      text: "Which SQL clause is used to filter grouped aggregate results created by GROUP BY?",
      options: { A: "WHERE", B: "ORDER BY", C: "HAVING", D: "DISTINCT" },
      correctOption: "C",
      marks: 4,
      explanation: "WHERE filters rows before grouping; HAVING filters groups after aggregation.",
      createdAt: now,
    },
    {
      id: "q_cod_4",
      examId: exam2Id,
      order: 4,
      text: "What is the decimal value of the binary number 101101₂?",
      options: { A: "43", B: "45", C: "47", D: "49" },
      correctOption: "B",
      marks: 4,
      explanation: "32 + 0 + 8 + 4 + 0 + 1 = 45.",
      createdAt: now,
    },
    {
      id: "q_cod_5",
      examId: exam2Id,
      order: 5,
      text: "Which sorting algorithm guarantees O(n log n) time complexity in the best, average, and worst cases?",
      options: { A: "Quick Sort", B: "Insertion Sort", C: "Merge Sort", D: "Bubble Sort" },
      correctOption: "C",
      marks: 4,
      explanation: "Merge Sort always divides arrays in half and merges in linear time: O(n log n) always.",
      createdAt: now,
    },
    {
      id: "q_cod_6",
      examId: exam2Id,
      order: 6,
      text: "In HTTP, which status code indicates that the request requires user authentication?",
      options: { A: "400", B: "401", C: "403", D: "404" },
      correctOption: "B",
      marks: 4,
      explanation: "401 Unauthorized means valid authentication credentials are missing or invalid.",
      createdAt: now,
    },

    // Exam 3: GK & Reasoning (5 real MCQs)
    {
      id: "q_gk_1",
      examId: exam3Id,
      order: 1,
      text: "Which article of the Indian Constitution is famously known as the 'Heart and Soul' of the Constitution?",
      options: { A: "Article 14", B: "Article 19", C: "Article 21", D: "Article 32" },
      correctOption: "D",
      marks: 2,
      explanation: "Dr. B.R. Ambedkar described Article 32 (Right to Constitutional Remedies) as the heart and soul.",
      createdAt: now,
    },
    {
      id: "q_gk_2",
      examId: exam3Id,
      order: 2,
      text: "Which planet in our Solar System rotates in the opposite direction (east to west) compared to most others?",
      options: { A: "Mars", B: "Venus", C: "Jupiter", D: "Saturn" },
      correctOption: "B",
      marks: 2,
      explanation: "Venus exhibits retrograde rotation (along with Uranus tilted on its side).",
      createdAt: now,
    },
    {
      id: "q_gk_3",
      examId: exam3Id,
      order: 3,
      text: "Pointing to a photograph, Ravi says: 'He is the only son of my father's mother.' Who is in the photograph?",
      options: { A: "Ravi's brother", B: "Ravi's uncle", C: "Ravi's father", D: "Ravi himself" },
      correctOption: "C",
      marks: 2,
      explanation: "Ravi's father's mother is his grandmother; her only son is Ravi's father.",
      createdAt: now,
    },
    {
      id: "q_gk_4",
      examId: exam3Id,
      order: 4,
      text: "What is the SI unit of electrical resistance?",
      options: { A: "Volt", B: "Ampere", C: "Ohm", D: "Watt" },
      correctOption: "C",
      marks: 2,
      explanation: "Resistance is measured in Ohms (Ω).",
      createdAt: now,
    },
    {
      id: "q_gk_5",
      examId: exam3Id,
      order: 5,
      text: "Which organization developed India's UPI (Unified Payments Interface)?",
      options: { A: "SEBI", B: "NPCI", C: "SIDBI", D: "NITI Aayog" },
      correctOption: "B",
      marks: 2,
      explanation: "UPI was developed by the National Payments Corporation of India (NPCI).",
      createdAt: now,
    },
  ];

  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  return {
    meta: {
      regSeq: 0,
      seededAt: now,
    },
    settings: {
      siteName: "Apex Scholar Arena",
      tagline: "India's Proctored Competitive Scholarship Exams",
      announcement:
        "Registrations OPEN for 2027 Season — Topper of every exam wins ₹10,000 Cash Prize + Official Rank Certificate!",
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
      contactEmail: "support@apexscholar.in",
      contactPhone: "+91 98765 43210",
      defaultMaxTabSwitches: 3,
      rules: [
        "No AI tools (ChatGPT, Gemini, Copilot, etc.), search engines, or external notes allowed.",
        "Exam runs strictly in Fullscreen Mode — exiting fullscreen or switching tabs logs a violation strike.",
        "Copy, paste, right-click, print, screen-split, and DevTools shortcuts are actively blocked.",
        "Exceeding the maximum allowed strikes automatically terminates and submits your exam.",
        "Every question is auto-saved; server-enforced timers submit automatically at 00:00.",
      ],
      updatedAt: now,
    },
    users: [
      {
        id: adminId,
        role: "admin",
        name: "Exam Controller Admin",
        email: adminEmail,
        mobile: "",
        passwordHash: hashPassword(adminPassword),
        createdAt: now,
      },
    ],
    exams,
    questions,
    registrations: [],
    attempts: [],
    results: [],
  };
}

function ensureDbFile(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    const tmp = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(initial, null, 2), "utf8");
    fs.renameSync(tmp, DB_FILE);
  }
}

export function readDb(): Database {
  ensureDbFile();
  const raw = fs.readFileSync(DB_FILE, "utf8");
  return JSON.parse(raw) as Database;
}

export function writeDb(db: Database): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, DB_FILE);
}

export async function mutateDb<T>(fn: (db: Database) => T | Promise<T>): Promise<T> {
  let result!: T;
  const run = writeChain.then(async () => {
    const db = readDb();
    result = await fn(db);
    writeDb(db);
  });
  writeChain = run.catch(() => {});
  await run;
  return result;
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function nextRegNo(db: Database): string {
  db.meta.regSeq += 1;
  const year = new Date().getFullYear();
  return `EXM-${year}-${String(db.meta.regSeq).padStart(4, "0")}`;
}

export function sanitizeUser(user: User): SafeUser {
  const { passwordHash: _passwordHash, ...safe } = user;
  void _passwordHash;
  return safe;
}

export function gradeExamAndSaveResults(db: Database, examId: string) {
  const exam = db.exams.find((e) => e.id === examId);
  if (!exam) throw new Error("Exam not found");

  const examQuestions = db.questions
    .filter((q) => q.examId === examId)
    .sort((a, b) => a.order - b.order);

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Auto-finalize any expired IN_PROGRESS attempts before grading
  for (const attempt of db.attempts) {
    if (
      attempt.examId === examId &&
      attempt.status === "IN_PROGRESS" &&
      new Date(attempt.expiresAt).getTime() <= nowMs
    ) {
      attempt.status = "AUTO_SUBMITTED_TIME";
      attempt.submittedAt = attempt.expiresAt;
    }
  }

  const submittedAttempts = db.attempts.filter(
    (a) => a.examId === examId && a.status !== "IN_PROGRESS"
  );

  const totalMarks = examQuestions.reduce((acc, q) => acc + q.marks, 0);

  const rawResults = submittedAttempts.map((attempt) => {
    const user = db.users.find((u) => u.id === attempt.userId);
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
      id: `res_${attempt.id}`,
      examId,
      attemptId: attempt.id,
      userId: attempt.userId,
      registrationId: attempt.registrationId,
      regNo: attempt.regNo,
      studentName: user?.name ?? "Unknown Student",
      college: user?.college ?? "—",
      course: [user?.course, user?.branch].filter(Boolean).join(" • ") || "—",
      email: user?.email ?? "",
      mobile: user?.mobile ?? "",
      totalQuestions: examQuestions.length,
      correctCount,
      wrongCount,
      unansweredCount,
      score: roundedScore,
      totalMarks,
      percentage,
      accuracy,
      passed: percentage >= exam.passingPercentage,
      rank: 0,
      totalParticipants: submittedAttempts.length,
      timeTakenSeconds,
      attemptStatus: attempt.status,
      tabSwitchCount: attempt.tabSwitchCount,
      violationCount: attempt.violations.length,
      breakdown,
      generatedAt: nowIso,
    };
  });

  // Rank: higher score first, then faster completion time, then fewer violations
  rawResults.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.timeTakenSeconds !== b.timeTakenSeconds) return a.timeTakenSeconds - b.timeTakenSeconds;
    return a.violationCount - b.violationCount;
  });

  rawResults.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  // Replace results for this exam cleanly (preserving results of all other exams)
  db.results = [...db.results.filter((r) => r.examId !== examId), ...rawResults];
  exam.resultsGeneratedAt = nowIso;
  exam.updatedAt = nowIso;

  return rawResults;
}
