export interface ExamTopic {
  slug: string;
  title: string;
  shortName: string;
  category: "SSC" | "Railway" | "Banking" | "State PSC" | "Police" | "Tech & Coding";
  tagline: string;
  description: string;
  subjects: string[];
  pattern: string;
  bilingual: boolean;
  topStates: string[];
}

export const EXAM_TOPICS: ExamTopic[] = [
  {
    slug: "ssc-cgl-mock-test",
    title: "SSC CGL Online Mock Test Series & Daily 50-Q Quiz",
    shortName: "SSC CGL",
    category: "SSC",
    tagline: "Tier 1 & Tier 2 timed CBT practice with bilingual EN/Hindi toggle",
    description:
      "Prepare for SSC CGL with proctored online mock tests, real negative-marking calculations, All-India percentile rankings, question-wise solutions, and a free Daily 50-Question SSC CGL rotation quiz.",
    subjects: ["General Intelligence & Reasoning", "General Awareness & GK", "Quantitative Aptitude", "English Comprehension"],
    pattern: "CBT Timed Format • Negative Marking Ready • EN / हिंदी",
    bilingual: true,
    topStates: ["uttar-pradesh", "bihar", "delhi", "rajasthan", "madhya-pradesh", "haryana"],
  },
  {
    slug: "ssc-chsl-mock-test",
    title: "SSC CHSL Online Mock Test Series & Practice Sets",
    shortName: "SSC CHSL",
    category: "SSC",
    tagline: "Sharpen speed and accuracy for SSC CHSL Tier 1 & 2 CBT exams",
    description:
      "Attempt full-length timed SSC CHSL online mock tests with instant answer review, accuracy analytics, and printable merit certificates designed for college students across India.",
    subjects: ["Reasoning Ability", "Quantitative Aptitude", "General Awareness", "English Language"],
    pattern: "60-Min Sprint Pattern • Instant Solutions • EN / हिंदी",
    bilingual: true,
    topStates: ["uttar-pradesh", "bihar", "delhi", "rajasthan", "west-bengal", "jharkhand"],
  },
  {
    slug: "ssc-mts-mock-test",
    title: "SSC MTS & Havaldar Online Test Series",
    shortName: "SSC MTS",
    category: "SSC",
    tagline: "Bilingual mock exams and daily GK/Reasoning sprints for SSC MTS",
    description:
      "Build daily consistency for SSC MTS with timed online mock exams, reasoning puzzles with diagrams, current affairs quizzes, and detailed scorecards.",
    subjects: ["Numerical & Math Ability", "Reasoning", "General Awareness", "English Language"],
    pattern: "Session-Based CBT • Instant Rank Card • EN / हिंदी",
    bilingual: true,
    topStates: ["bihar", "uttar-pradesh", "madhya-pradesh", "odisha", "assam", "west-bengal"],
  },
  {
    slug: "ssc-cpo-mock-test",
    title: "SSC CPO SI Online Mock Test Series",
    shortName: "SSC CPO",
    category: "SSC",
    tagline: "Proctored CBT mocks for Delhi Police & CAPF Sub-Inspector aspirants",
    description:
      "Practice SSC CPO Paper 1 online tests under exam-like fullscreen proctoring with All-India rankings, time-taken analysis, and full bilingual explanations.",
    subjects: ["General Intelligence", "General Knowledge", "Quantitative Aptitude", "English Comprehension"],
    pattern: "Strict Proctored CBT • Speed Analytics • EN / हिंदी",
    bilingual: true,
    topStates: ["delhi", "haryana", "uttar-pradesh", "rajasthan", "uttarakhand", "madhya-pradesh"],
  },
  {
    slug: "rrb-ntpc-mock-test",
    title: "RRB NTPC Online Mock Test Series (CBT 1 & CBT 2)",
    shortName: "RRB NTPC",
    category: "Railway",
    tagline: "100-question 90-minute CBT practice with 1/3 negative marking",
    description:
      "Train specifically for Railway NTPC CBT 1 with authentic exam timers, General Awareness (40), Mathematics (30), and Reasoning (30) breakdowns, plus bilingual Hindi/English toggle.",
    subjects: ["General Awareness", "Mathematics", "General Intelligence & Reasoning", "Science Fundamentals"],
    pattern: "100 Q / 90 Min • 1/3 Negative • EN / हिंदी",
    bilingual: true,
    topStates: ["bihar", "uttar-pradesh", "rajasthan", "west-bengal", "andhra-pradesh", "tamil-nadu"],
  },
  {
    slug: "rrb-group-d-mock-test",
    title: "RRB Group D Online Test Series & Science Practice",
    shortName: "RRB Group D",
    category: "Railway",
    tagline: "Focused General Science, Math & Reasoning CBT mock tests",
    description:
      "Prepare for Railway Group D CBT exams with fast mobile-friendly mock tests, physics & chemistry numerical drills, and instant step-by-step solutions.",
    subjects: ["General Science", "Mathematics", "Reasoning", "General Awareness & Current Affairs"],
    pattern: "Mobile & Laptop CBT • Instant Review • EN / हिंदी",
    bilingual: true,
    topStates: ["bihar", "uttar-pradesh", "jharkhand", "madhya-pradesh", "odisha", "assam"],
  },
  {
    slug: "ibps-po-clerk-mock-test",
    title: "IBPS PO & Clerk Online Mock Test Series",
    shortName: "IBPS Banking",
    category: "Banking",
    tagline: "Timed sectional speed drills for banking exam aspirants",
    description:
      "Improve your calculation speed, puzzle solving, and verbal accuracy with proctored online mock tests modeled for IBPS PO, Clerk, and RRB Banking exams.",
    subjects: ["Quantitative Aptitude", "Logical Reasoning", "English Language", "Banking Awareness"],
    pattern: "Timed Speed Tests • Accuracy Tracking",
    bilingual: false,
    topStates: ["maharashtra", "karnataka", "telangana", "tamil-nadu", "gujarat", "kerala"],
  },
  {
    slug: "sbi-po-clerk-mock-test",
    title: "SBI PO & Junior Associate Online Mock Test Series",
    shortName: "SBI Banking",
    category: "Banking",
    tagline: "High-accuracy CBT mock exams & DI/Reasoning puzzles",
    description:
      "Benchmark your SBI Prelims & Mains preparation with diagram-supported Data Interpretation questions, live timers, and All-India rank cards.",
    subjects: ["Data Interpretation", "Reasoning Puzzles", "English Comprehension", "Current Affairs"],
    pattern: "Diagram Questions • Detailed Solutions",
    bilingual: false,
    topStates: ["maharashtra", "delhi", "karnataka", "west-bengal", "tamil-nadu", "punjab"],
  },
  {
    slug: "up-police-si-constable-mock-test",
    title: "UP Police SI & Constable Online Mock Test Series",
    shortName: "UP Police",
    category: "Police",
    tagline: "Bilingual Hindi/English practice tests for Uttar Pradesh Police",
    description:
      "Practice GK, Hindi/English verbal ability, Numerical Aptitude, and Reasoning tailored for UP Police SI, Constable, and UPSSSC PET aspirants.",
    subjects: ["General Knowledge", "Numerical Ability", "Mental Aptitude & Reasoning", "Verbal Ability"],
    pattern: "Bilingual CBT • Rank Analytics • EN / हिंदी",
    bilingual: true,
    topStates: ["uttar-pradesh", "delhi", "uttarakhand", "madhya-pradesh", "bihar"],
  },
  {
    slug: "bpsc-mock-test",
    title: "BPSC CCE Online Mock Test Series & Bihar GK Practice",
    shortName: "BPSC",
    category: "State PSC",
    tagline: "Comprehensive GS, History, Polity & Current Affairs mock tests",
    description:
      "Attempt disciplined timed mock tests covering Indian Polity, Modern History, Geography, Science, and Current Affairs for BPSC and BSSC aspirants.",
    subjects: ["Indian Polity", "History & Culture", "General Science", "Current Affairs"],
    pattern: "Full-Length GS Mocks • EN / हिंदी",
    bilingual: true,
    topStates: ["bihar", "jharkhand", "uttar-pradesh", "delhi", "west-bengal"],
  },
  {
    slug: "rpsc-reet-mock-test",
    title: "RPSC RAS & REET Online Mock Test Series",
    shortName: "RPSC / REET",
    category: "State PSC",
    tagline: "Structured online mock exams with negative-marking analytics",
    description:
      "Prepare for Rajasthan competitive exams with strict proctored mock tests, full answer explanations, and progress trend charts.",
    subjects: ["General Knowledge", "Polity & Economy", "Reasoning & Aptitude", "Current Affairs"],
    pattern: "Timed Mock Series • EN / हिंदी",
    bilingual: true,
    topStates: ["rajasthan", "haryana", "madhya-pradesh", "gujarat", "delhi"],
  },
  {
    slug: "mppsc-mp-police-mock-test",
    title: "MPPSC & MP Police Online Mock Test Series",
    shortName: "MPPSC / Police",
    category: "State PSC",
    tagline: "Bilingual aptitude & GS mock tests for Madhya Pradesh aspirants",
    description:
      "Build exam-day stamina with accurate timers, negative-marking tracking, and daily 50-question GS/Reasoning challenges.",
    subjects: ["General Studies", "Aptitude & Reasoning", "General Science", "Current Affairs"],
    pattern: "Proctored CBT • EN / हिंदी",
    bilingual: true,
    topStates: ["madhya-pradesh", "chhattisgarh", "uttar-pradesh", "rajasthan", "maharashtra"],
  },
  {
    slug: "mpsc-online-test-series",
    title: "MPSC & Maharashtra Police Online Test Series",
    shortName: "MPSC",
    category: "State PSC",
    tagline: "All-India rank mock exams for Maharashtra competitive aspirants",
    description:
      "Practice timed GS, Polity, Economy, and Reasoning CBT tests with instant performance charts and retry-wrong-questions practice mode.",
    subjects: ["Polity & Governance", "History & Geography", "CSAT Reasoning", "Current Affairs"],
    pattern: "Smart Wrong-Question Retry • Merit Certificate",
    bilingual: false,
    topStates: ["maharashtra", "goa", "gujarat", "karnataka"],
  },
  {
    slug: "wbcs-online-mock-test",
    title: "WBCS & West Bengal Police Online Mock Test Series",
    shortName: "WBCS",
    category: "State PSC",
    tagline: "Competitive GS, Reasoning & English mock series for West Bengal",
    description:
      "Attempt disciplined timed CBT tests with accuracy tracking, detailed explanations, and free daily GK quizzes.",
    subjects: ["Indian History", "Polity & Economy", "General Science", "English & Reasoning"],
    pattern: "Timed CBT • Full Answer Keys",
    bilingual: false,
    topStates: ["west-bengal", "assam", "odisha", "bihar", "jharkhand"],
  },
  {
    slug: "html-css-javascript-live-course",
    title: "HTML, CSS & JavaScript Live Online Course (Zero to Pro)",
    shortName: "Web Dev Live",
    category: "Tech & Coding",
    tagline: "Daily teacher-led live frontend coding classes from mobile or laptop",
    description:
      "Master HTML structure, responsive CSS layouts, and interactive JavaScript through live instructor-led batches with real-time doubt solving, collaborative whiteboard, recorded replays, PDF notes, and participation certificate.",
    subjects: ["HTML5 Semantic Structure", "CSS3 Flexbox, Grid & Responsive Design", "JavaScript DOM & Logic", "Real-World Projects"],
    pattern: "Live Interactive Batch • Replays & Notes • Certificate",
    bilingual: true,
    topStates: ["delhi", "maharashtra", "karnataka", "telangana", "uttar-pradesh", "tamil-nadu"],
  },
  {
    slug: "daily-gk-reasoning-quiz",
    title: "Daily Free 50-Question Reasoning, GK & Current Affairs Quiz",
    shortName: "Daily 50-Q Quiz",
    category: "SSC",
    tagline: "Fresh 50-question rotation every 24 hours from a 25,000+ engine",
    description:
      "Build a daily competitive exam habit in just minutes with mixed Reasoning, General Knowledge, General Science, and Current Affairs questions updated automatically every 24 hours.",
    subjects: ["Logical Reasoning", "General Knowledge", "General Science", "Current Affairs"],
    pattern: "Free Daily • Public Mini-Leaderboard • Streak Tracking",
    bilingual: true,
    topStates: ["uttar-pradesh", "bihar", "rajasthan", "delhi", "madhya-pradesh", "maharashtra"],
  },
];

export function getExamTopicBySlug(slug: string): ExamTopic | null {
  const clean = decodeURIComponent(slug).trim().toLowerCase();
  return EXAM_TOPICS.find((t) => t.slug === clean) ?? null;
}
