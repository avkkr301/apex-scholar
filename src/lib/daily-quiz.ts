import type { OptionKey } from "./types";
import {
  DAILY_QUIZ_ENGINE_POOL_ESTIMATE,
  DAILY_QUIZ_POOL_LABEL,
  generateDailySectionQuestions,
} from "./daily-quiz-engine";

export { DAILY_QUIZ_ENGINE_POOL_ESTIMATE, DAILY_QUIZ_POOL_LABEL };

export type DailyQuizSection =
  | "Reasoning"
  | "GK"
  | "GS"
  | "Current Affairs";

export interface DailyQuizQuestion {
  id: string;
  topic: DailyQuizSection;
  text: string;
  options: Record<OptionKey, string>;
  correctOption: OptionKey;
  explanation: string;
}

export const DAILY_QUIZ_SECTIONS: DailyQuizSection[] = [
  "Reasoning",
  "GK",
  "GS",
  "Current Affairs",
];

export const DAILY_QUIZ_TOTAL_QUESTIONS = 50;
export const DAILY_QUIZ_DURATION_SECONDS = 35 * 60; // 35 minutes (SSC CGL pace)

const SECTION_QUOTA: Record<DailyQuizSection, number> = {
  Reasoning: 13,
  GK: 13,
  GS: 12,
  "Current Affairs": 12,
};

/**
 * 120 Original Advance-Level SSC CGL Pattern MCQs:
 *   - 30 Reasoning
 *   - 30 General Knowledge (Polity, History, Geography, Economy, Culture)
 *   - 30 General Science (Physics, Chemistry, Biology)
 *   - 30 Current Affairs (National, Space, Defence, Sports, Awards, Economy, Summits)
 *
 * Every 24 hours at 00:00 IST, 50 balanced questions (13+13+12+12) auto-rotate deterministically.
 */
export const DAILY_QUIZ_BANK: DailyQuizQuestion[] = [
  // ======================== REASONING (30) ========================
  {
    id: "rs-01",
    topic: "Reasoning",
    text: "Find the missing number in the series: 7, 16, 34, 70, 142, ?",
    options: { A: "280", B: "284", C: "286", D: "288" },
    correctOption: "C",
    explanation: "Pattern: (×2) + 2 each step → 142 × 2 + 2 = 286.",
  },
  {
    id: "rs-02",
    topic: "Reasoning",
    text: "Select the option related to the third term like the second is to the first: 14 : 210 :: 16 : ?",
    options: { A: "256", B: "272", C: "288", D: "240" },
    correctOption: "B",
    explanation: "n : n(n + 1) → 14 × 15 = 210; 16 × 17 = 272.",
  },
  {
    id: "rs-03",
    topic: "Reasoning",
    text: "In a certain digit-sum code, each letter is replaced by the single-digit sum of its alphabet position (e.g., R=18→9, E=5, A=1). How is 'MIND' coded?",
    options: { A: "4954", B: "4945", C: "5944", D: "3954" },
    correctOption: "A",
    explanation: "M(13→1+3=4), I(9), N(14→1+4=5), D(4) → 4954.",
  },
  {
    id: "rs-04",
    topic: "Reasoning",
    text: "Statements: All pens are books. Some books are tables. Conclusions: I. Some tables are pens. II. Some books are pens.",
    options: {
      A: "Only I follows",
      B: "Only II follows",
      C: "Both I and II follow",
      D: "Neither follows",
    },
    correctOption: "B",
    explanation: "All pens are books guarantees Some books are pens (II). No definite link exists between tables and pens (I).",
  },
  {
    id: "rs-05",
    topic: "Reasoning",
    text: "Pointing to a woman, Rohit said, 'She is the daughter of the only daughter of my maternal grandfather's wife.' Who is the woman to Rohit?",
    options: { A: "Sister", B: "Aunt", C: "Cousin", D: "Mother" },
    correctOption: "A",
    explanation: "Maternal grandfather's wife = grandmother; her only daughter = Rohit's mother; her daughter = Rohit's sister.",
  },
  {
    id: "rs-06",
    topic: "Reasoning",
    text: "What is the angle between the hour hand and minute hand of a clock at 4:20?",
    options: { A: "0°", B: "5°", C: "10°", D: "15°" },
    correctOption: "C",
    explanation: "Angle = |30H − 5.5M| = |120 − 110| = 10°.",
  },
  {
    id: "rs-07",
    topic: "Reasoning",
    text: "If 1st January 2024 was a Monday, what day of the week was 1st January 2025?",
    options: { A: "Tuesday", B: "Wednesday", C: "Thursday", D: "Friday" },
    correctOption: "B",
    explanation: "2024 is a leap year (+2 odd days). Monday + 2 = Wednesday.",
  },
  {
    id: "rs-08",
    topic: "Reasoning",
    text: "A walks 12 m North, turns right and walks 5 m. What is the shortest distance from the starting point?",
    options: { A: "11 m", B: "13 m", C: "15 m", D: "17 m" },
    correctOption: "B",
    explanation: "By Pythagoras: √(12² + 5²) = √(144 + 25) = √169 = 13 m.",
  },
  {
    id: "rs-09",
    topic: "Reasoning",
    text: "Find the odd number-pair out:",
    options: { A: "8 : 504", B: "6 : 210", C: "5 : 120", D: "4 : 64" },
    correctOption: "D",
    explanation: "Pattern is n³ − n: 8³−8=504, 6³−6=210, 5³−5=120, but 4³−4=60 (not 64).",
  },
  {
    id: "rs-10",
    topic: "Reasoning",
    text: "In a row of 45 students, Priya is 18th from the left. What is her rank from the right?",
    options: { A: "27th", B: "28th", C: "29th", D: "26th" },
    correctOption: "B",
    explanation: "Rank from right = (Total − Left) + 1 = (45 − 18) + 1 = 28th.",
  },
  {
    id: "rs-11",
    topic: "Reasoning",
    text: "Complete the letter series: BDF, CFI, DHL, EJO, ?",
    options: { A: "FLR", B: "FKR", C: "GLR", D: "FMS" },
    correctOption: "A",
    explanation: "1st letter +1 (F), 2nd letter +2 (L), 3rd letter +3 (R) → FLR.",
  },
  {
    id: "rs-12",
    topic: "Reasoning",
    text: "If '+' means '×', '−' means '÷', '×' means '−', and '÷' means '+', evaluate: 18 ÷ 6 + 4 − 2 × 5",
    options: { A: "25", B: "21", C: "19", D: "27" },
    correctOption: "A",
    explanation: "18 + 6 × 4 ÷ 2 − 5 = 18 + 12 − 5 = 25.",
  },
  {
    id: "rs-13",
    topic: "Reasoning",
    text: "Find the missing number in the series: 3, 5, 11, 29, 83, ?",
    options: { A: "241", B: "245", C: "249", D: "251" },
    correctOption: "B",
    explanation: "Differences: 2, 6, 18, 54 (×3 each) → next difference = 162 → 83 + 162 = 245.",
  },
  {
    id: "rs-14",
    topic: "Reasoning",
    text: "A cube painted red on all faces is cut into 64 identical smaller cubes. How many small cubes have NO face painted?",
    options: { A: "4", B: "8", C: "12", D: "16" },
    correctOption: "B",
    explanation: "n = ∛64 = 4. Unpainted cubes = (n − 2)³ = 2³ = 8.",
  },
  {
    id: "rs-15",
    topic: "Reasoning",
    text: "A cube painted blue on all faces is cut into 125 smaller cubes. How many cubes have exactly TWO faces painted?",
    options: { A: "24", B: "36", C: "48", D: "54" },
    correctOption: "B",
    explanation: "n = 5. Two-face painted = 12(n − 2) = 12 × 3 = 36.",
  },
  {
    id: "rs-16",
    topic: "Reasoning",
    text: "How many times do the hands of a clock coincide (overlap) in 24 hours?",
    options: { A: "20", B: "22", C: "24", D: "11" },
    correctOption: "B",
    explanation: "Hands coincide 11 times in 12 hours, so 22 times in 24 hours.",
  },
  {
    id: "rs-17",
    topic: "Reasoning",
    text: "Select the word-pair expressing the same relationship as 'Seismograph : Earthquake':",
    options: {
      A: "Barometer : Pressure",
      B: "Thermometer : Electricity",
      C: "Compass : Temperature",
      D: "Hygrometer : Speed",
    },
    correctOption: "A",
    explanation: "Seismograph measures earthquakes; Barometer measures atmospheric pressure.",
  },
  {
    id: "rs-18",
    topic: "Reasoning",
    text: "Statements: No car is a bus. All buses are trains. Conclusions: I. No car is a train. II. Some trains are buses.",
    options: {
      A: "Only I follows",
      B: "Only II follows",
      C: "Both follow",
      D: "Neither follows",
    },
    correctOption: "B",
    explanation: "All buses are trains guarantees Some trains are buses (II). Cars may still overlap with trains (I is uncertain).",
  },
  {
    id: "rs-19",
    topic: "Reasoning",
    text: "In a code, 'FLOWER' is coded as 'GMPXFS' (+1). How is 'GARDEN' coded with alternating +1, −1 starting +1?",
    options: { A: "HZSCFM", B: "HZSEFM", C: "HZQCFM", D: "HZSCFO" },
    correctOption: "A",
    explanation: "G+1=H, A−1=Z, R+1=S, D−1=C, E+1=F, N−1=M → HZSCFM.",
  },
  {
    id: "rs-20",
    topic: "Reasoning",
    text: "Five friends P, Q, R, S, T sit in a row facing North. P is immediate left of Q. R is immediate right of S. T is between Q and S. Who sits in the middle?",
    options: { A: "Q", B: "T", C: "S", D: "R" },
    correctOption: "B",
    explanation: "Order from left to right: P, Q, T, S, R. Middle person is T.",
  },
  {
    id: "rs-21",
    topic: "Reasoning",
    text: "Which number replaces '?' in: 4, 9, 25, 49, 121, ?",
    options: { A: "144", B: "169", C: "196", D: "225" },
    correctOption: "B",
    explanation: "Squares of prime numbers: 2², 3², 5², 7², 11², 13² = 169.",
  },
  {
    id: "rs-22",
    topic: "Reasoning",
    text: "If A + B means A is brother of B, A − B means A is sister of B, and A × B means A is father of B, what does P × Q − R mean?",
    options: {
      A: "P is father of R",
      B: "P is uncle of R",
      C: "P is brother of R",
      D: "P is grandfather of R",
    },
    correctOption: "A",
    explanation: "P is father of Q, and Q is sister of R → P is father of R.",
  },
  {
    id: "rs-23",
    topic: "Reasoning",
    text: "At 9:00 AM, a man faces the sun (East). He turns 135° clockwise, then 90° anti-clockwise. Which direction is he facing?",
    options: { A: "South-East", B: "North-East", C: "South", D: "North-West" },
    correctOption: "A",
    explanation: "Net rotation = +45° clockwise from East → South-East.",
  },
  {
    id: "rs-24",
    topic: "Reasoning",
    text: "Find the odd word out:",
    options: { A: "Rhombus", B: "Parallelogram", C: "Cylinder", D: "Trapezium" },
    correctOption: "C",
    explanation: "Cylinder is a 3D solid; the others are 2D quadrilaterals.",
  },
  {
    id: "rs-25",
    topic: "Reasoning",
    text: "How many triangles are in a square with both its diagonals drawn?",
    options: { A: "4", B: "6", C: "8", D: "10" },
    correctOption: "C",
    explanation: "4 small triangles + 4 larger triangles formed by two adjacent halves = 8.",
  },
  {
    id: "rs-26",
    topic: "Reasoning",
    text: "Find the missing term: 2, 12, 36, 80, 150, ?",
    options: { A: "216", B: "242", C: "252", D: "264" },
    correctOption: "C",
    explanation: "Pattern: n³ + n² → 1³+1²=2, 2³+2²=12, 3³+3²=36, 4³+4²=80, 5³+5²=150, 6³+6²=252.",
  },
  {
    id: "rs-27",
    topic: "Reasoning",
    text: "In a dice shown with opposite faces summing to 7 (standard dice), what is opposite to 3?",
    options: { A: "2", B: "4", C: "5", D: "6" },
    correctOption: "B",
    explanation: "Standard dice opposite faces sum to 7 → 7 − 3 = 4.",
  },
  {
    id: "rs-28",
    topic: "Reasoning",
    text: "Choose the mirror image time of 8:20 on a 12-hour analog clock:",
    options: { A: "3:40", B: "4:40", C: "3:20", D: "4:20" },
    correctOption: "A",
    explanation: "Mirror time = 11:60 − 8:20 = 3:40.",
  },
  {
    id: "rs-29",
    topic: "Reasoning",
    text: "If today is Friday, what day will it be after 100 days?",
    options: { A: "Saturday", B: "Sunday", C: "Monday", D: "Tuesday" },
    correctOption: "B",
    explanation: "100 mod 7 = 2 odd days. Friday + 2 = Sunday.",
  },
  {
    id: "rs-30",
    topic: "Reasoning",
    text: "Select the number set following the same logic as (4, 10, 28):",
    options: { A: "(3, 8, 22)", B: "(5, 13, 37)", C: "(6, 15, 42)", D: "(2, 6, 18)" },
    correctOption: "B",
    explanation: "Rule: (a×3−2)=b, (b×3−2)=c → 4→10→28; 5→13→37.",
  },

  // ======================== GENERAL KNOWLEDGE (30) ========================
  {
    id: "gk-01",
    topic: "GK",
    text: "Which Constitutional Amendment Act added the words 'Socialist', 'Secular', and 'Integrity' to the Preamble of India?",
    options: { A: "42nd Amendment", B: "44th Amendment", C: "52nd Amendment", D: "73rd Amendment" },
    correctOption: "A",
    explanation: "The 42nd Amendment Act (1976), often called the 'Mini-Constitution', added those three words.",
  },
  {
    id: "gk-02",
    topic: "GK",
    text: "Which Article of the Indian Constitution provides for the Uniform Civil Code (UCC)?",
    options: { A: "Article 40", B: "Article 44", C: "Article 48", D: "Article 50" },
    correctOption: "B",
    explanation: "Article 44 under DPSP directs the State to secure a Uniform Civil Code.",
  },
  {
    id: "gk-03",
    topic: "GK",
    text: "Who presides over a Joint Sitting of both Houses of Parliament under Article 108?",
    options: {
      A: "President of India",
      B: "Vice President",
      C: "Speaker of Lok Sabha",
      D: "Chief Justice of India",
    },
    correctOption: "C",
    explanation: "The President summons the joint sitting; the Speaker of Lok Sabha presides over it.",
  },
  {
    id: "gk-04",
    topic: "GK",
    text: "The 'Tenth Schedule' of the Indian Constitution deals with:",
    options: {
      A: "Panchayati Raj",
      B: "Anti-Defection Law",
      C: "Official Languages",
      D: "Union & State Lists",
    },
    correctOption: "B",
    explanation: "Added by the 52nd Amendment (1985), the Tenth Schedule contains anti-defection provisions.",
  },
  {
    id: "gk-05",
    topic: "GK",
    text: "Who founded the 'Servants of India Society' in 1905?",
    options: {
      A: "Bal Gangadhar Tilak",
      B: "Gopal Krishna Gokhale",
      C: "Lala Lajpat Rai",
      D: "M.G. Ranade",
    },
    correctOption: "B",
    explanation: "Gopal Krishna Gokhale founded it in Pune in 1905 to train citizens for national service.",
  },
  {
    id: "gk-06",
    topic: "GK",
    text: "Which Battle laid the foundation of British political rule in India in 1757?",
    options: { A: "Battle of Buxar", B: "Battle of Plassey", C: "Battle of Panipat", D: "Battle of Wandiwash" },
    correctOption: "B",
    explanation: "The Battle of Plassey (1757) gave the East India Company decisive control over Bengal.",
  },
  {
    id: "gk-07",
    topic: "GK",
    text: "In which Buddhist Council was Buddhism divided into Hinayana and Mahayana?",
    options: { A: "First", B: "Second", C: "Third", D: "Fourth" },
    correctOption: "D",
    explanation: "Held in Kashmir under Kanishka, the Fourth Council split Buddhism into Hinayana and Mahayana.",
  },
  {
    id: "gk-08",
    topic: "GK",
    text: "Who authored the ancient Sanskrit treatise 'Arthashastra'?",
    options: { A: "Kalidasa", B: "Kautilya (Chanakya)", C: "Panini", D: "Banabhatta" },
    correctOption: "B",
    explanation: "Kautilya (Vishnugupta/Chanakya), advisor to Chandragupta Maurya, wrote Arthashastra.",
  },
  {
    id: "gk-09",
    topic: "GK",
    text: "Which river is called the 'Dakshin Ganga' (Ganga of the South)?",
    options: { A: "Krishna", B: "Kaveri", C: "Godavari", D: "Mahanadi" },
    correctOption: "C",
    explanation: "Godavari is India's second-longest river and is called Dakshin Ganga.",
  },
  {
    id: "gk-10",
    topic: "GK",
    text: "Which pass connects Leh (Ladakh) to Srinagar?",
    options: { A: "Rohtang Pass", B: "Zoji La Pass", C: "Nathu La Pass", D: "Bara-Lacha La" },
    correctOption: "B",
    explanation: "Zoji La connects the Kashmir Valley (Srinagar) with Ladakh (Leh).",
  },
  {
    id: "gk-11",
    topic: "GK",
    text: "The 'Eight Degree Channel' separates:",
    options: {
      A: "Andaman and Nicobar",
      B: "Minicoy and Maldives",
      C: "India and Sri Lanka",
      D: "Kavaratti and Minicoy",
    },
    correctOption: "B",
    explanation: "8° Channel separates Minicoy Island (India) from the Maldives; 9° separates Minicoy from Lakshadweep.",
  },
  {
    id: "gk-12",
    topic: "GK",
    text: "Which soil type in India is also known as 'Regur Soil' and ideal for cotton?",
    options: { A: "Alluvial", B: "Laterite", C: "Black Soil", D: "Red Soil" },
    correctOption: "C",
    explanation: "Black (Regur) soil retains moisture well and is ideal for cotton cultivation.",
  },
  {
    id: "gk-13",
    topic: "GK",
    text: "Which classical dance form originated in Andhra Pradesh?",
    options: { A: "Kathakali", B: "Kuchipudi", C: "Mohiniyattam", D: "Sattriya" },
    correctOption: "B",
    explanation: "Kuchipudi originated in Andhra Pradesh; Sattriya is from Assam.",
  },
  {
    id: "gk-14",
    topic: "GK",
    text: "The Finance Commission of India is constituted under which Article?",
    options: { A: "Article 263", B: "Article 280", C: "Article 312", D: "Article 324" },
    correctOption: "B",
    explanation: "Article 280 empowers the President to constitute the Finance Commission every 5 years.",
  },
  {
    id: "gk-15",
    topic: "GK",
    text: "What does 'Repo Rate' refer to in RBI monetary policy?",
    options: {
      A: "Rate at which RBI borrows from banks",
      B: "Rate at which banks borrow short-term funds from RBI",
      C: "Cash reserves held with RBI",
      D: "Inflation target band",
    },
    correctOption: "B",
    explanation: "Repo Rate is the rate at which commercial banks borrow from RBI against securities.",
  },
  {
    id: "gk-16",
    topic: "GK",
    text: "Which Five-Year Plan in India adopted the 'Mahalanobis Model'?",
    options: { A: "First Plan", B: "Second Plan", C: "Third Plan", D: "Fourth Plan" },
    correctOption: "B",
    explanation: "The Second Five-Year Plan (1956–61) focused on heavy industrialization under the Mahalanobis Model.",
  },
  {
    id: "gk-17",
    topic: "GK",
    text: "Who was the first Indian woman to preside over a session of the Indian National Congress?",
    options: { A: "Annie Besant", B: "Sarojini Naidu", C: "Indira Gandhi", D: "Vijaya Lakshmi Pandit" },
    correctOption: "B",
    explanation: "Sarojini Naidu (1925 Kanpur) was the first Indian woman; Annie Besant (1917) was the first woman overall.",
  },
  {
    id: "gk-18",
    topic: "GK",
    text: "The 'Hornbill Festival' is celebrated annually in which Indian state?",
    options: { A: "Manipur", B: "Nagaland", C: "Meghalaya", D: "Mizoram" },
    correctOption: "B",
    explanation: "Known as the 'Festival of Festivals', Hornbill is celebrated every December in Nagaland.",
  },
  {
    id: "gk-19",
    topic: "GK",
    text: "Which Mughal emperor built the Buland Darwaza at Fatehpur Sikri?",
    options: { A: "Humayun", B: "Akbar", C: "Jahangir", D: "Shah Jahan" },
    correctOption: "B",
    explanation: "Akbar built Buland Darwaza to commemorate his victory over Gujarat.",
  },
  {
    id: "gk-20",
    topic: "GK",
    text: "Which Writ is issued by a higher court to stop a lower court from exceeding its jurisdiction?",
    options: { A: "Habeas Corpus", B: "Mandamus", C: "Prohibition", D: "Quo Warranto" },
    correctOption: "C",
    explanation: "Prohibition directs a lower court/tribunal to halt proceedings beyond its authority.",
  },
  {
    id: "gk-21",
    topic: "GK",
    text: "Where is India's only floating National Park (Keibul Lamjao) located?",
    options: { A: "Assam", B: "Manipur", C: "Odisha", D: "Kerala" },
    correctOption: "B",
    explanation: "Keibul Lamjao sits on Loktak Lake in Manipur and is home to the Sangai deer.",
  },
  {
    id: "gk-22",
    topic: "GK",
    text: "Which Article empowers the President of India to promulgate Ordinances?",
    options: { A: "Article 123", B: "Article 143", C: "Article 213", D: "Article 356" },
    correctOption: "A",
    explanation: "Article 123 applies to the President; Article 213 applies to State Governors.",
  },
  {
    id: "gk-23",
    topic: "GK",
    text: "Which ancient Harappan site is famous for its dockyard?",
    options: { A: "Kalibangan", B: "Dholavira", C: "Lothal", D: "Mohenjo-daro" },
    correctOption: "C",
    explanation: "Lothal (Gujarat) had an advanced tidal dockyard used for maritime trade.",
  },
  {
    id: "gk-24",
    topic: "GK",
    text: "Which atmospheric layer contains the Ozone Layer that absorbs harmful UV rays?",
    options: { A: "Troposphere", B: "Stratosphere", C: "Mesosphere", D: "Thermosphere" },
    correctOption: "B",
    explanation: "Most atmospheric ozone lies in the Stratosphere (~15–35 km altitude).",
  },
  {
    id: "gk-25",
    topic: "GK",
    text: "Who introduced the 'Permanent Settlement' system in Bengal in 1793?",
    options: { A: "Lord Dalhousie", B: "Lord Cornwallis", C: "Lord Wellesley", D: "Warren Hastings" },
    correctOption: "B",
    explanation: "Lord Cornwallis introduced Permanent Settlement in 1793.",
  },
  {
    id: "gk-26",
    topic: "GK",
    text: "Which river forms the world's largest river island, Majuli?",
    options: { A: "Ganga", B: "Brahmaputra", C: "Indus", D: "Narmada" },
    correctOption: "B",
    explanation: "Majuli lies in the Brahmaputra River in Assam.",
  },
  {
    id: "gk-27",
    topic: "GK",
    text: "What is the minimum age to become a member of the Rajya Sabha?",
    options: { A: "21 years", B: "25 years", C: "30 years", D: "35 years" },
    correctOption: "C",
    explanation: "Lok Sabha = 25 years; Rajya Sabha = 30 years; President/Governor = 35 years.",
  },
  {
    id: "gk-28",
    topic: "GK",
    text: "Which instrument is Pandit Ravi Shankar world-famous for playing?",
    options: { A: "Sarod", B: "Sitar", C: "Santoor", D: "Shehnai" },
    correctOption: "B",
    explanation: "Pt. Ravi Shankar was a legendary Sitar maestro.",
  },
  {
    id: "gk-29",
    topic: "GK",
    text: "The 'Fiscal Deficit' is defined as Total Expenditure minus:",
    options: {
      A: "Revenue Receipts only",
      B: "Total Receipts excluding borrowings",
      C: "Non-tax revenue only",
      D: "Direct taxes only",
    },
    correctOption: "B",
    explanation: "Fiscal Deficit reflects total borrowing requirements of the government.",
  },
  {
    id: "gk-30",
    topic: "GK",
    text: "The 'Montagu–Chelmsford Reforms' formed the basis of which Act?",
    options: {
      A: "Indian Councils Act 1909",
      B: "Government of India Act 1919",
      C: "Government of India Act 1935",
      D: "Indian Independence Act 1947",
    },
    correctOption: "B",
    explanation: "The 1919 Act introduced Dyarchy in provinces based on Montagu–Chelmsford Reforms.",
  },

  // ======================== GENERAL SCIENCE (30) ========================
  {
    id: "gs-01",
    topic: "GS",
    text: "Which organelle is known as the 'Powerhouse of the Cell'?",
    options: { A: "Ribosome", B: "Mitochondria", C: "Golgi Body", D: "Lysosome" },
    correctOption: "B",
    explanation: "Mitochondria generate ATP via cellular respiration.",
  },
  {
    id: "gs-02",
    topic: "GS",
    text: "Deficiency of Vitamin B12 causes which condition?",
    options: { A: "Scurvy", B: "Rickets", C: "Pernicious Anemia", D: "Beriberi" },
    correctOption: "C",
    explanation: "Vitamin B12 (Cobalamin) deficiency leads to pernicious/megaloblastic anemia.",
  },
  {
    id: "gs-03",
    topic: "GS",
    text: "What is the SI unit of magnetic flux?",
    options: { A: "Tesla", B: "Weber", C: "Henry", D: "Gauss" },
    correctOption: "B",
    explanation: "Magnetic flux is measured in Weber (Wb); flux density is Tesla (T).",
  },
  {
    id: "gs-04",
    topic: "GS",
    text: "Which lens is used to correct Myopia (near-sightedness)?",
    options: { A: "Convex lens", B: "Concave lens", C: "Cylindrical lens", D: "Bifocal lens" },
    correctOption: "B",
    explanation: "A diverging (concave) lens shifts the focal point back onto the retina.",
  },
  {
    id: "gs-05",
    topic: "GS",
    text: "What is the chemical formula of 'Bleaching Powder'?",
    options: { A: "NaHCO₃", B: "CaOCl₂", C: "Na₂CO₃", D: "CaSO₄·½H₂O" },
    correctOption: "B",
    explanation: "Bleaching powder is Calcium Oxychloride (CaOCl₂).",
  },
  {
    id: "gs-06",
    topic: "GS",
    text: "Which metal stays liquid at room temperature?",
    options: { A: "Gallium", B: "Mercury", C: "Bromine", D: "Sodium" },
    correctOption: "B",
    explanation: "Mercury (Hg) is the only metal liquid at standard room temperature (Bromine is a non-metal).",
  },
  {
    id: "gs-07",
    topic: "GS",
    text: "Which blood group is considered the 'Universal Donor'?",
    options: { A: "AB+", B: "AB−", C: "O+", D: "O−" },
    correctOption: "D",
    explanation: "O negative lacks A, B, and Rh antigens on RBCs, making it the universal donor.",
  },
  {
    id: "gs-08",
    topic: "GS",
    text: "Ohm's Law gives the relationship between:",
    options: {
      A: "Voltage, Current, and Resistance",
      B: "Force, Mass, and Acceleration",
      C: "Power, Energy, and Time",
      D: "Pressure, Volume, and Temperature",
    },
    correctOption: "A",
    explanation: "Ohm's Law states V = I × R at constant temperature.",
  },
  {
    id: "gs-09",
    topic: "GS",
    text: "Which gas causes the 'greenhouse effect' most strongly by volume after water vapour?",
    options: { A: "Nitrogen", B: "Carbon Dioxide (CO₂)", C: "Argon", D: "Neon" },
    correctOption: "B",
    explanation: "CO₂ is the principal long-lived anthropogenic greenhouse gas.",
  },
  {
    id: "gs-10",
    topic: "GS",
    text: "The 'pH' of pure neutral water at 25°C is:",
    options: { A: "5", B: "6", C: "7", D: "8" },
    correctOption: "C",
    explanation: "pH 7 is neutral; <7 is acidic and >7 is basic/alkaline.",
  },
  {
    id: "gs-11",
    topic: "GS",
    text: "Which part of the human brain regulates balance and posture?",
    options: { A: "Cerebrum", B: "Cerebellum", C: "Medulla", D: "Thalamus" },
    correctOption: "B",
    explanation: "The cerebellum coordinates voluntary movement, balance, and posture.",
  },
  {
    id: "gs-12",
    topic: "GS",
    text: "What phenomenon explains why the sky appears blue?",
    options: { A: "Dispersion", B: "Rayleigh Scattering", C: "Total Internal Reflection", D: "Diffraction" },
    correctOption: "B",
    explanation: "Short-wavelength blue light scatters more strongly off atmospheric molecules.",
  },
  {
    id: "gs-13",
    topic: "GS",
    text: "Which alloy is made by combining Copper and Zinc?",
    options: { A: "Bronze", B: "Brass", C: "Solder", D: "Steel" },
    correctOption: "B",
    explanation: "Brass = Copper + Zinc; Bronze = Copper + Tin.",
  },
  {
    id: "gs-14",
    topic: "GS",
    text: "Which acid is naturally found in vinegar?",
    options: { A: "Citric acid", B: "Acetic acid", C: "Formic acid", D: "Tartaric acid" },
    correctOption: "B",
    explanation: "Vinegar contains ~5–8% acetic acid (CH₃COOH).",
  },
  {
    id: "gs-15",
    topic: "GS",
    text: "Sound waves cannot travel through:",
    options: { A: "Steel", B: "Water", C: "Air", D: "Vacuum" },
    correctOption: "D",
    explanation: "Sound is a mechanical longitudinal wave requiring a material medium.",
  },
  {
    id: "gs-16",
    topic: "GS",
    text: "Which vitamin helps primarily in blood clotting?",
    options: { A: "Vitamin A", B: "Vitamin C", C: "Vitamin D", D: "Vitamin K" },
    correctOption: "D",
    explanation: "Vitamin K activates clotting factors like prothrombin.",
  },
  {
    id: "gs-17",
    topic: "GS",
    text: "Which element has the highest electronegativity on the Pauling scale?",
    options: { A: "Oxygen", B: "Chlorine", C: "Fluorine", D: "Nitrogen" },
    correctOption: "C",
    explanation: "Fluorine has an electronegativity of 3.98, the highest of all elements.",
  },
  {
    id: "gs-18",
    topic: "GS",
    text: "What is the escape velocity from the surface of Earth?",
    options: { A: "7.9 km/s", B: "9.8 km/s", C: "11.2 km/s", D: "15.0 km/s" },
    correctOption: "C",
    explanation: "Earth's escape velocity is approximately 11.2 km/s.",
  },
  {
    id: "gs-19",
    topic: "GS",
    text: "Which gland is known as the 'Master Gland' of the human endocrine system?",
    options: { A: "Thyroid", B: "Pituitary", C: "Adrenal", D: "Pancreas" },
    correctOption: "B",
    explanation: "The pituitary gland regulates several other endocrine glands via tropic hormones.",
  },
  {
    id: "gs-20",
    topic: "GS",
    text: "What is the chemical name of Baking Soda?",
    options: {
      A: "Sodium Carbonate",
      B: "Sodium Bicarbonate",
      C: "Calcium Carbonate",
      D: "Potassium Hydroxide",
    },
    correctOption: "B",
    explanation: "Baking soda is Sodium Bicarbonate (NaHCO₃).",
  },
  {
    id: "gs-21",
    topic: "GS",
    text: "Which process converts solid directly into gas without passing through liquid state?",
    options: { A: "Condensation", B: "Sublimation", C: "Evaporation", D: "Fusion" },
    correctOption: "B",
    explanation: "Camphor, naphthalene, and dry ice undergo sublimation.",
  },
  {
    id: "gs-22",
    topic: "GS",
    text: "Which microorganism causes Malaria?",
    options: { A: "Virus", B: "Bacterium", C: "Protozoan (Plasmodium)", D: "Fungus" },
    correctOption: "C",
    explanation: "Malaria is caused by Plasmodium protozoa transmitted by female Anopheles mosquitoes.",
  },
  {
    id: "gs-23",
    topic: "GS",
    text: "Which law states that 'every action has an equal and opposite reaction'?",
    options: { A: "Newton's 1st Law", B: "Newton's 2nd Law", C: "Newton's 3rd Law", D: "Hooke's Law" },
    correctOption: "C",
    explanation: "Newton's Third Law describes action-reaction force pairs.",
  },
  {
    id: "gs-24",
    topic: "GS",
    text: "What is the atomic number of Carbon?",
    options: { A: "4", B: "6", C: "8", D: "12" },
    correctOption: "B",
    explanation: "Carbon has 6 protons, giving it atomic number 6.",
  },
  {
    id: "gs-25",
    topic: "GS",
    text: "Which pigment gives leaves their green color and absorbs sunlight for photosynthesis?",
    options: { A: "Melanin", B: "Chlorophyll", C: "Haemoglobin", D: "Carotene" },
    correctOption: "B",
    explanation: "Chlorophyll contains magnesium at its center and powers photosynthesis.",
  },
  {
    id: "gs-26",
    topic: "GS",
    text: "Which instrument measures electric current in a circuit?",
    options: { A: "Voltmeter", B: "Ammeter", C: "Ohmmeter", D: "Barometer" },
    correctOption: "B",
    explanation: "Ammeter is connected in series to measure electric current in amperes.",
  },
  {
    id: "gs-27",
    topic: "GS",
    text: "Dry ice is the solid form of:",
    options: { A: "Nitrogen", B: "Oxygen", C: "Carbon Dioxide", D: "Methane" },
    correctOption: "C",
    explanation: "Solid CO₂ is called dry ice because it sublimates directly into gas.",
  },
  {
    id: "gs-28",
    topic: "GS",
    text: "How many chambers does a healthy human heart have?",
    options: { A: "2", B: "3", C: "4", D: "5" },
    correctOption: "C",
    explanation: "Two upper atria and two lower ventricles (4 chambers).",
  },
  {
    id: "gs-29",
    topic: "GS",
    text: "Which noble gas is commonly used inside glowing advertising sign tubes to produce red-orange light?",
    options: { A: "Argon", B: "Neon", C: "Helium", D: "Krypton" },
    correctOption: "B",
    explanation: "Neon emits a bright reddish-orange glow under electrical discharge.",
  },
  {
    id: "gs-30",
    topic: "GS",
    text: "What is the SI unit of Power?",
    options: { A: "Joule", B: "Newton", C: "Watt", D: "Pascal" },
    correctOption: "C",
    explanation: "1 Watt = 1 Joule per second.",
  },

  // ======================== CURRENT AFFAIRS (30) ========================
  {
    id: "ca-01",
    topic: "Current Affairs",
    text: "Which mission made India the first country to land near the lunar south pole?",
    options: { A: "Chandrayaan-2", B: "Chandrayaan-3", C: "Aditya-L1", D: "Gaganyaan" },
    correctOption: "B",
    explanation: "Chandrayaan-3's Vikram lander touched down near the lunar south pole in August 2023 (celebrated as National Space Day on 23 Aug).",
  },
  {
    id: "ca-02",
    topic: "Current Affairs",
    text: "National Space Day in India is observed every year on:",
    options: { A: "15 August", B: "23 August", C: "14 July", D: "28 February" },
    correctOption: "B",
    explanation: "23 August commemorates Chandrayaan-3's historic soft landing on the Moon.",
  },
  {
    id: "ca-03",
    topic: "Current Affairs",
    text: "What is the primary objective of ISRO's 'Aditya-L1' mission?",
    options: {
      A: "Studying Mars atmosphere",
      B: "Studying the Sun from Lagrange Point L1",
      C: "Mapping Venus volcanoes",
      D: "Tracking asteroids",
    },
    correctOption: "B",
    explanation: "Aditya-L1 is India's first solar observatory placed in a halo orbit around L1.",
  },
  {
    id: "ca-04",
    topic: "Current Affairs",
    text: "Which statutory body publishes the 'Global Innovation Index' (GII)?",
    options: { A: "WTO", B: "WIPO", C: "IMF", D: "World Bank" },
    correctOption: "B",
    explanation: "World Intellectual Property Organization (WIPO) publishes the annual GII.",
  },
  {
    id: "ca-05",
    topic: "Current Affairs",
    text: "India's indigenous digital public infrastructure stack including Aadhaar, UPI, and DigiLocker is globally referred to as:",
    options: { A: "India Stack", B: "Bharat Net", C: "Cyber Grid", D: "Unified Net" },
    correctOption: "A",
    explanation: "India Stack powers open, interoperable digital identity, payments, and data consent.",
  },
  {
    id: "ca-06",
    topic: "Current Affairs",
    text: "Which Indian city hosted the 2023 G20 Leaders' Summit?",
    options: { A: "Mumbai", B: "Bengaluru", C: "New Delhi", D: "Hyderabad" },
    correctOption: "C",
    explanation: "The New Delhi Leaders' Summit adopted the historic New Delhi Declaration and inducted the African Union.",
  },
  {
    id: "ca-07",
    topic: "Current Affairs",
    text: "Which regional bloc was admitted as a permanent member of the G20 during India's Presidency?",
    options: { A: "ASEAN", B: "African Union", C: "SAARC", D: "Mercosur" },
    correctOption: "B",
    explanation: "The African Union joined the G20 as a permanent member in 2023.",
  },
  {
    id: "ca-08",
    topic: "Current Affairs",
    text: "Which Act replaced the Indian Penal Code (IPC) in India's recent criminal law overhaul?",
    options: {
      A: "Bharatiya Nagarik Suraksha Sanhita",
      B: "Bharatiya Nyaya Sanhita (BNS)",
      C: "Bharatiya Sakshya Adhiniyam",
      D: "Public Safety Code",
    },
    correctOption: "B",
    explanation: "BNS replaced IPC, BNSS replaced CrPC, and BSA replaced the Indian Evidence Act (effective July 2024).",
  },
  {
    id: "ca-09",
    topic: "Current Affairs",
    text: "India's first underwater metro rail service operates in which city?",
    options: { A: "Mumbai", B: "Kochi", C: "Kolkata", D: "Chennai" },
    correctOption: "C",
    explanation: "Kolkata Metro's East-West corridor passes beneath the Hooghly River.",
  },
  {
    id: "ca-10",
    topic: "Current Affairs",
    text: "Which organisation conducts the 'Exercise Malabar' naval drills alongside India?",
    options: {
      A: "NATO",
      B: "QUAD (India, US, Japan, Australia)",
      C: "BRICS",
      D: "SCO",
    },
    correctOption: "B",
    explanation: "Malabar is a multilateral naval exercise among the QUAD nations.",
  },
  {
    id: "ca-11",
    topic: "Current Affairs",
    text: "Which Constitutional Amendment Act reserves one-third of seats for women in Lok Sabha and State Assemblies?",
    options: { A: "103rd", B: "104th", C: "105th", D: "106th" },
    correctOption: "D",
    explanation: "The 106th Amendment Act (Nari Shakti Vandan Adhiniyam, 2023) mandates 33% women's reservation.",
  },
  {
    id: "ca-12",
    topic: "Current Affairs",
    text: "Who releases the 'Human Development Index' (HDI) annually?",
    options: { A: "UNDP", B: "WHO", C: "UNESCO", D: "IMF" },
    correctOption: "A",
    explanation: "The United Nations Development Programme (UNDP) computes HDI using life expectancy, education, and income.",
  },
  {
    id: "ca-13",
    topic: "Current Affairs",
    text: "Where is the headquarters of the International Solar Alliance (ISA)?",
    options: { A: "Geneva", B: "Paris", C: "Gurugram (India)", D: "Nairobi" },
    correctOption: "C",
    explanation: "Co-founded by India and France, ISA is headquartered in Gurugram, Haryana.",
  },
  {
    id: "ca-14",
    topic: "Current Affairs",
    text: "Which program aims to send Indian astronauts to Low Earth Orbit aboard an indigenous spacecraft?",
    options: { A: "Samudrayaan", B: "Gaganyaan", C: "Shukrayaan", D: "XPoSat" },
    correctOption: "B",
    explanation: "Gaganyaan is ISRO's maiden human spaceflight mission.",
  },
  {
    id: "ca-15",
    topic: "Current Affairs",
    text: "Which mission by India explores deep-sea polymetallic nodules using the submersible 'Matsya 6000'?",
    options: { A: "Samudrayaan", B: "Sagar Mala", C: "Varuna", D: "Jal Jeevan" },
    correctOption: "A",
    explanation: "Under the Deep Ocean Mission, Samudrayaan sends Matsya 6000 to ~6,000 m depth.",
  },
  {
    id: "ca-16",
    topic: "Current Affairs",
    text: "Which new criminal law replaced the Indian Evidence Act, 1872?",
    options: {
      A: "Bharatiya Nyaya Sanhita",
      B: "Bharatiya Nagarik Suraksha Sanhita",
      C: "Bharatiya Sakshya Adhiniyam (BSA)",
      D: "Digital Evidence Act",
    },
    correctOption: "C",
    explanation: "Bharatiya Sakshya Adhiniyam (BSA) modernizes evidence law including electronic records.",
  },
  {
    id: "ca-17",
    topic: "Current Affairs",
    text: "India's longest sea bridge, the Atal Bihari Vajpayee Sewri–Nhava Sheva Atal Setu, is located in:",
    options: { A: "Gujarat", B: "Maharashtra", C: "Tamil Nadu", D: "Goa" },
    correctOption: "B",
    explanation: "Atal Setu (MTHL) spans ~21.8 km connecting Mumbai with Navi Mumbai.",
  },
  {
    id: "ca-18",
    topic: "Current Affairs",
    text: "Which international forum includes Brazil, Russia, India, China, and South Africa plus newly expanded members?",
    options: { A: "BIMSTEC", B: "BRICS", C: "OPEC", D: "G7" },
    correctOption: "B",
    explanation: "BRICS expanded in 2024 adding Egypt, Ethiopia, Iran, and UAE (and Indonesia in 2025).",
  },
  {
    id: "ca-19",
    topic: "Current Affairs",
    text: "Which Indian scheme promotes rooftop solar installations for households across India?",
    options: {
      A: "PM-Surya Ghar: Muft Bijli Yojana",
      B: "PM-KISAN",
      C: "PM-MITRA",
      D: "UJJWALA 2.0",
    },
    correctOption: "A",
    explanation: "PM-Surya Ghar subsidizes rooftop solar for up to 300 units of free electricity per month.",
  },
  {
    id: "ca-20",
    topic: "Current Affairs",
    text: "Which country hosted the 2024 Summer Olympics?",
    options: { A: "Japan", B: "France (Paris)", C: "USA", D: "Italy" },
    correctOption: "B",
    explanation: "Paris hosted the 2024 Summer Olympics; Los Angeles hosts in 2028.",
  },
  {
    id: "ca-21",
    topic: "Current Affairs",
    text: "Which Indian won gold in Javelin Throw at Tokyo 2020 and silver at Paris 2024 Olympics?",
    options: { A: "Abhinav Bindra", B: "Neeraj Chopra", C: "Arshad Nadeem", D: "Devendra Jhajharia" },
    correctOption: "B",
    explanation: "Neeraj Chopra became India's first track-and-field Olympic gold & back-to-back medalist.",
  },
  {
    id: "ca-22",
    topic: "Current Affairs",
    text: "India's Central Bank Digital Currency (CBDC) launched by RBI is popularly called:",
    options: { A: "e-Rupee (e₹)", B: "DigiCoin", C: "BharatPay", D: "UPI-X" },
    correctOption: "A",
    explanation: "The RBI launched both wholesale (e₹-W) and retail (e₹-R) CBDC pilots.",
  },
  {
    id: "ca-23",
    topic: "Current Affairs",
    text: "Which city is known as the host of the 2028 Summer Olympics?",
    options: { A: "Brisbane", B: "Los Angeles", C: "London", D: "Seoul" },
    correctOption: "B",
    explanation: "Los Angeles hosts the 2028 Summer Games; Brisbane hosts 2032.",
  },
  {
    id: "ca-24",
    topic: "Current Affairs",
    text: "What is the name of India's X-ray polarimetry satellite launched by ISRO in January 2024?",
    options: { A: "AstroSat-2", B: "XPoSat", C: "INSAT-3DS", D: "EOS-08" },
    correctOption: "B",
    explanation: "XPoSat studies cosmic X-ray sources such as black holes and neutron stars.",
  },
  {
    id: "ca-25",
    topic: "Current Affairs",
    text: "Which bilateral military exercise is conducted between India and the United States?",
    options: { A: "Yudh Abhyas", B: "Garuda", C: "Indra", D: "Surya Kiran" },
    correctOption: "A",
    explanation: "Yudh Abhyas is India–US army exercise; Indra is with Russia; Surya Kiran is with Nepal.",
  },
  {
    id: "ca-26",
    topic: "Current Affairs",
    text: "Which global initiative launched by India connects the Middle East and Europe via rail and shipping?",
    options: { A: "IMEC", B: "BRI", C: "INSTC", D: "TAPI" },
    correctOption: "A",
    explanation: "India–Middle East–Europe Economic Corridor (IMEC) was announced at G20 2023.",
  },
  {
    id: "ca-27",
    topic: "Current Affairs",
    text: "Who won the 2024 FIDE World Chess Championship to become the youngest-ever undisputed World Champion?",
    options: { A: "R. Praggnanandhaa", B: "D. Gukesh", C: "Arjun Erigaisi", D: "Vidit Gujrathi" },
    correctOption: "B",
    explanation: "Dommaraju Gukesh defeated Ding Liren in Singapore in December 2024 at age 18.",
  },
  {
    id: "ca-28",
    topic: "Current Affairs",
    text: "What is the name of India's first indigenous aircraft carrier commissioned in 2022?",
    options: { A: "INS Vikramaditya", B: "INS Vikrant", C: "INS Arihant", D: "INS Vishal" },
    correctOption: "B",
    explanation: "INS Vikrant (IAC-1) was built by Cochin Shipyard Limited.",
  },
  {
    id: "ca-29",
    topic: "Current Affairs",
    text: "Which scheme empowers rural women self-help groups to operate agricultural drones?",
    options: {
      A: "Namo Drone Didi",
      B: "PM-SVANidhi",
      C: "PM-VISHWAKARMA",
      D: "Stand-Up India",
    },
    correctOption: "A",
    explanation: "Namo Drone Didi equips women SHGs with drones for nano-fertilizer spraying.",
  },
  {
    id: "ca-30",
    topic: "Current Affairs",
    text: "Which country hosted the COP29 UN Climate Change Conference in November 2024?",
    options: { A: "UAE (Dubai)", B: "Azerbaijan (Baku)", C: "Brazil (Belém)", D: "Egypt" },
    correctOption: "B",
    explanation: "Baku, Azerbaijan hosted COP29; Belém, Brazil hosts COP30.",
  },
];

export function getIstDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Returns the ISO timestamp of the upcoming midnight IST (00:00 IST) auto-reset.
 */
export function getNextIstMidnightIso(date = new Date()): string {
  const istKey = getIstDateKey(date);
  // Start of current IST day in UTC = YYYY-MM-DDT00:00:00+05:30
  const startOfIstDay = new Date(`${istKey}T00:00:00+05:30`).getTime();
  return new Date(startOfIstDay + 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Deterministically builds 50 balanced, non-repeating SSC CGL-pattern questions
 * every 24 hours (00:00 IST) from the 25,000+ hybrid curated + verified-fact-table
 * + procedural engine (plus optional Supabase custom bank rows):
 *   - 13 Reasoning
 *   - 13 General Knowledge (GK)
 *   - 12 General Science (GS)
 *   - 12 Current Affairs
 */
export function getDailyQuizQuestionsWithCustomBank(
  dateKey: string,
  customPool: DailyQuizQuestion[] = []
): DailyQuizQuestion[] {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }

  const selected: DailyQuizQuestion[] = [];
  DAILY_QUIZ_SECTIONS.forEach((section, secIdx) => {
    const sectionSeed = (hash + (secIdx + 1) * 9973) >>> 0;
    const generated = generateDailySectionQuestions(
      section,
      SECTION_QUOTA[section],
      sectionSeed,
      DAILY_QUIZ_BANK,
      customPool
    );
    selected.push(...generated);
  });

  return selected;
}

export function getDailyQuizQuestions(dateKey: string): DailyQuizQuestion[] {
  return getDailyQuizQuestionsWithCustomBank(dateKey, []);
}
