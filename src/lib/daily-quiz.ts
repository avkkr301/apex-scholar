import type { OptionKey } from "./types";

export interface DailyQuizQuestion {
  id: string;
  topic: "Aptitude" | "Reasoning" | "GK" | "CS & SQL";
  text: string;
  options: Record<OptionKey, string>;
  correctOption: OptionKey;
  explanation: string;
}

export const DAILY_QUIZ_BANK: DailyQuizQuestion[] = [
  {
    id: "dq-01",
    topic: "Aptitude",
    text: "A train 180 m long passes a pole in 9 seconds. What is its speed in km/h?",
    options: { A: "64 km/h", B: "72 km/h", C: "75 km/h", D: "80 km/h" },
    correctOption: "B",
    explanation: "Speed = 180 / 9 = 20 m/s. Multiply by 18/5 → 20 × 18 / 5 = 72 km/h.",
  },
  {
    id: "dq-02",
    topic: "Aptitude",
    text: "If 25% of a number is 75, what is 40% of the same number?",
    options: { A: "100", B: "110", C: "120", D: "140" },
    correctOption: "C",
    explanation: "Number = 75 × 4 = 300. 40% of 300 = 120.",
  },
  {
    id: "dq-03",
    topic: "Reasoning",
    text: "Find the next number in the series: 2, 6, 12, 20, 30, ?",
    options: { A: "36", B: "40", C: "42", D: "44" },
    correctOption: "C",
    explanation: "Differences increase by 2: +4, +6, +8, +10, +12 → 30 + 12 = 42.",
  },
  {
    id: "dq-04",
    topic: "GK",
    text: "Which organization developed India's UPI (Unified Payments Interface)?",
    options: { A: "SEBI", B: "NPCI", C: "SIDBI", D: "NITI Aayog" },
    correctOption: "B",
    explanation: "UPI was developed by the National Payments Corporation of India (NPCI).",
  },
  {
    id: "dq-05",
    topic: "CS & SQL",
    text: "Which SQL clause filters aggregated groups created by GROUP BY?",
    options: { A: "WHERE", B: "ORDER BY", C: "HAVING", D: "DISTINCT" },
    correctOption: "C",
    explanation: "WHERE filters individual rows before grouping; HAVING filters groups after GROUP BY.",
  },
  {
    id: "dq-06",
    topic: "Aptitude",
    text: "Pipe A fills a tank in 10 hours and Pipe B fills it in 15 hours. Together, how long do they take?",
    options: { A: "5 hours", B: "6 hours", C: "7.5 hours", D: "8 hours" },
    correctOption: "B",
    explanation: "Combined time = (10 × 15) / (10 + 15) = 150 / 25 = 6 hours.",
  },
  {
    id: "dq-07",
    topic: "Reasoning",
    text: "If CAT is coded as 24 (3+1+20), how is DOG coded?",
    options: { A: "24", B: "26", C: "28", D: "30" },
    correctOption: "B",
    explanation: "D(4) + O(15) + G(7) = 26.",
  },
  {
    id: "dq-08",
    topic: "GK",
    text: "Which article of the Indian Constitution guarantees the Right to Constitutional Remedies?",
    options: { A: "Article 14", B: "Article 19", C: "Article 21", D: "Article 32" },
    correctOption: "D",
    explanation: "Article 32 was called the 'heart and soul' of the Constitution by Dr. B.R. Ambedkar.",
  },
  {
    id: "dq-09",
    topic: "CS & SQL",
    text: "What is the worst-case time complexity of Merge Sort?",
    options: { A: "O(n)", B: "O(n log n)", C: "O(n²)", D: "O(log n)" },
    correctOption: "B",
    explanation: "Merge Sort always divides the array in half and merges linearly: O(n log n).",
  },
  {
    id: "dq-10",
    topic: "Aptitude",
    text: "The average of 5 consecutive odd numbers is 27. What is the largest number?",
    options: { A: "29", B: "31", C: "33", D: "35" },
    correctOption: "B",
    explanation: "The numbers are 23, 25, 27, 29, 31. Largest = 31.",
  },
  {
    id: "dq-11",
    topic: "Reasoning",
    text: "Pointing to a photograph, Amit says: 'He is the only son of my grandfather's only son.' Who is in the photo?",
    options: { A: "Amit's father", B: "Amit's uncle", C: "Amit himself", D: "Amit's cousin" },
    correctOption: "C",
    explanation: "Grandfather's only son = Amit's father; his only son = Amit himself.",
  },
  {
    id: "dq-12",
    topic: "GK",
    text: "What is the SI unit of electrical resistance?",
    options: { A: "Volt", B: "Ampere", C: "Ohm", D: "Watt" },
    correctOption: "C",
    explanation: "Electrical resistance is measured in Ohms (Ω).",
  },
  {
    id: "dq-13",
    topic: "CS & SQL",
    text: "Which HTTP status code means 'Forbidden' (authenticated, but access denied)?",
    options: { A: "400", B: "401", C: "403", D: "404" },
    correctOption: "C",
    explanation: "401 = Unauthorized (login required); 403 = Forbidden (permission denied).",
  },
  {
    id: "dq-14",
    topic: "Aptitude",
    text: "A shopkeeper marks goods 40% above cost price and allows a 20% discount. What is the net profit %?",
    options: { A: "10%", B: "12%", C: "16%", D: "20%" },
    correctOption: "B",
    explanation: "Net % = 40 − 20 − (40×20)/100 = 20 − 8 = 12% profit.",
  },
  {
    id: "dq-15",
    topic: "Reasoning",
    text: "Find the odd one out: 121, 144, 169, 196, 210",
    options: { A: "121", B: "169", C: "196", D: "210" },
    correctOption: "D",
    explanation: "121(11²), 144(12²), 169(13²), 196(14²) are perfect squares; 210 is not.",
  },
  {
    id: "dq-16",
    topic: "GK",
    text: "Which planet rotates from east to west (retrograde rotation)?",
    options: { A: "Mars", B: "Venus", C: "Jupiter", D: "Saturn" },
    correctOption: "B",
    explanation: "Venus rotates clockwise (east to west) unlike most planets.",
  },
  {
    id: "dq-17",
    topic: "CS & SQL",
    text: "Which data structure uses LIFO (Last In, First Out)?",
    options: { A: "Queue", B: "Stack", C: "Min-Heap", D: "Hash Map" },
    correctOption: "B",
    explanation: "A Stack pushes and pops elements from the same end (LIFO).",
  },
  {
    id: "dq-18",
    topic: "Aptitude",
    text: "Two fair dice are thrown together. What is the probability of getting a sum of 9?",
    options: { A: "1/6", B: "1/8", C: "1/9", D: "5/36" },
    correctOption: "C",
    explanation: "Favorable pairs: (3,6),(4,5),(5,4),(6,3) → 4/36 = 1/9.",
  },
  {
    id: "dq-19",
    topic: "Reasoning",
    text: "A clock shows 3:00. What is the angle between the hour and minute hands?",
    options: { A: "60°", B: "75°", C: "90°", D: "120°" },
    correctOption: "C",
    explanation: "Each hour gap is 30°. 3 × 30° = 90°.",
  },
  {
    id: "dq-20",
    topic: "GK",
    text: "Which gas makes up roughly 78% of Earth's atmosphere?",
    options: { A: "Oxygen", B: "Carbon Dioxide", C: "Nitrogen", D: "Argon" },
    correctOption: "C",
    explanation: "Nitrogen accounts for ~78% of dry air; Oxygen is ~21%.",
  },
  {
    id: "dq-21",
    topic: "CS & SQL",
    text: "What is the decimal equivalent of binary 101101₂?",
    options: { A: "43", B: "45", C: "47", D: "49" },
    correctOption: "B",
    explanation: "32 + 0 + 8 + 4 + 0 + 1 = 45.",
  },
  {
    id: "dq-22",
    topic: "Aptitude",
    text: "Simple interest on ₹2,000 at 5% per annum for 3 years is:",
    options: { A: "₹250", B: "₹300", C: "₹350", D: "₹400" },
    correctOption: "B",
    explanation: "SI = (P × R × T) / 100 = (2000 × 5 × 3) / 100 = ₹300.",
  },
  {
    id: "dq-23",
    topic: "Reasoning",
    text: "Complete the series: 3, 9, 21, 45, 93, ?",
    options: { A: "179", B: "185", C: "189", D: "196" },
    correctOption: "C",
    explanation: "Pattern: (previous × 2) + 3 → (93 × 2) + 3 = 189.",
  },
  {
    id: "dq-24",
    topic: "GK",
    text: "Who is known as the Father of the Indian Space Program?",
    options: { A: "APJ Abdul Kalam", B: "Vikram Sarabhai", C: "Homi Bhabha", D: "Satish Dhawan" },
    correctOption: "B",
    explanation: "Dr. Vikram Sarabhai founded India's space program and spearheaded ISRO.",
  },
  {
    id: "dq-25",
    topic: "CS & SQL",
    text: "Searching a key in a balanced Binary Search Tree (BST) takes:",
    options: { A: "O(1)", B: "O(log n)", C: "O(n)", D: "O(n log n)" },
    correctOption: "B",
    explanation: "Balanced BST height is O(log n), so search cuts half the tree per step.",
  },
  {
    id: "dq-26",
    topic: "Aptitude",
    text: "If x : y = 3 : 5 and x + y = 64, what is the value of y?",
    options: { A: "24", B: "32", C: "40", D: "45" },
    correctOption: "C",
    explanation: "8 parts = 64 → 1 part = 8 → y = 5 × 8 = 40.",
  },
  {
    id: "dq-27",
    topic: "Reasoning",
    text: "Walking North, Ravi turns right, then right again. Which direction is he facing now?",
    options: { A: "East", B: "West", C: "South", D: "North" },
    correctOption: "C",
    explanation: "North → right (East) → right (South).",
  },
  {
    id: "dq-28",
    topic: "GK",
    text: "Where is the headquarters of the Reserve Bank of India (RBI)?",
    options: { A: "New Delhi", B: "Mumbai", C: "Kolkata", D: "Chennai" },
    correctOption: "B",
    explanation: "The RBI headquarters is located in Mumbai, Maharashtra.",
  },
  {
    id: "dq-29",
    topic: "CS & SQL",
    text: "Which traversal of a Binary Search Tree outputs elements in sorted ascending order?",
    options: { A: "Pre-order", B: "In-order", C: "Post-order", D: "Level-order" },
    correctOption: "B",
    explanation: "In-order traversal visits Left → Root → Right, yielding sorted values in a BST.",
  },
  {
    id: "dq-30",
    topic: "Aptitude",
    text: "If log₁₀(x) = 3 and log₁₀(y) = 2, what is log₁₀(x / y)?",
    options: { A: "1", B: "1.5", C: "5", D: "10" },
    correctOption: "A",
    explanation: "log(x / y) = log(x) − log(y) = 3 − 2 = 1.",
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
 * Deterministically selects 5 varied questions per IST calendar day.
 */
export function getDailyQuizQuestions(dateKey: string): DailyQuizQuestion[] {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const indices: number[] = [];
  const used = new Set<number>();
  let seed = hash;
  while (indices.length < 5 && used.size < DAILY_QUIZ_BANK.length) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const idx = seed % DAILY_QUIZ_BANK.length;
    if (!used.has(idx)) {
      used.add(idx);
      indices.push(idx);
    }
  }
  return indices.map((i) => DAILY_QUIZ_BANK[i]);
}
