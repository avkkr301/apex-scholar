export type IndiaRegion =
  | "North India"
  | "South India"
  | "East India"
  | "West India"
  | "Central India"
  | "Northeast India";

export interface StateSeed {
  slug: string;
  name: string;
  region: IndiaRegion;
  isUT?: boolean;
  languages: string;
  popularExams: string[];
  focusNote: string;
  cities: string[];
}

export interface IndiaLocation {
  slug: string;
  name: string;
  type: "state" | "city";
  isUT?: boolean;
  stateName: string;
  stateSlug: string;
  region: IndiaRegion;
  languages: string;
  popularExams: string[];
  focusNote: string;
}

export const INDIA_STATES_AND_UTS: StateSeed[] = [
  {
    slug: "uttar-pradesh",
    name: "Uttar Pradesh",
    region: "North India",
    languages: "English & Hindi (Bilingual)",
    popularExams: ["UPPSC PCS", "UP Police SI & Constable", "UPSSSC PET", "SSC CGL & CHSL", "RRB NTPC", "Web Development"],
    focusNote: "Structured bilingual Hindi/English mock tests and daily live interactive batches tailored for Uttar Pradesh aspirants.",
    cities: ["Lucknow", "Prayagraj", "Kanpur", "Varanasi", "Agra", "Noida", "Greater Noida", "Ghaziabad", "Meerut", "Bareilly", "Aligarh", "Gorakhpur", "Moradabad", "Jhansi", "Mathura", "Ayodhya"],
  },
  {
    slug: "bihar",
    name: "Bihar",
    region: "East India",
    languages: "English & Hindi (Bilingual)",
    popularExams: ["BPSC CCE", "Bihar Police SI", "BSSC Inter Level", "SSC CGL & MTS", "RRB NTPC & Group D", "Full-Stack Coding"],
    focusNote: "Fast-paced bilingual mock exams and daily live doubt-solving sessions designed for Bihar competitive exam students.",
    cities: ["Patna", "Gaya", "Muzaffarpur", "Bhagalpur", "Darbhanga", "Purnia", "Ara", "Begusarai", "Katihar", "Sasaram"],
  },
  {
    slug: "delhi",
    name: "Delhi NCR",
    region: "North India",
    isUT: true,
    languages: "English & Hindi (Bilingual)",
    popularExams: ["SSC CGL & CPO", "DSSSB", "Delhi Police", "UPSC Prelims Mock", "IBPS PO & Clerk", "HTML, CSS & JavaScript"],
    focusNote: "Proctored CBT test series and interactive live classes built for Delhi University and NCR coaching aspirants.",
    cities: ["New Delhi", "Dwarka", "Rohini", "Mukherjee Nagar", "Laxmi Nagar", "South Delhi"],
  },
  {
    slug: "rajasthan",
    name: "Rajasthan",
    region: "North India",
    languages: "English & Hindi (Bilingual)",
    popularExams: ["RPSC RAS", "REET", "Rajasthan Police", "RSMSSB CET", "SSC CGL & CHSL", "RRB ALP"],
    focusNote: "Timed CBT mock exams with accurate negative marking and live classes tailored for Rajasthan aspirants.",
    cities: ["Jaipur", "Jodhpur", "Kota", "Udaipur", "Ajmer", "Bikaner", "Alwar", "Bhilwara", "Sikar", "Bharatpur"],
  },
  {
    slug: "madhya-pradesh",
    name: "Madhya Pradesh",
    region: "Central India",
    languages: "English & Hindi (Bilingual)",
    popularExams: ["MPPSC", "MP Police Constable & SI", "MP Vyapam / ESB", "SSC CGL", "RRB NTPC", "Computer & Web Skills"],
    focusNote: "Daily aptitude quizzes, full-length bilingual mocks, and live faculty mentoring across Madhya Pradesh.",
    cities: ["Bhopal", "Indore", "Gwalior", "Jabalpur", "Ujjain", "Rewa", "Sagar", "Satna", "Dewas"],
  },
  {
    slug: "maharashtra",
    name: "Maharashtra",
    region: "West India",
    languages: "English & Hindi",
    popularExams: ["MPSC Rajyaseva", "Maharashtra Police", "IBPS & SBI PO", "SSC CGL & CHSL", "RRB NTPC", "Frontend Development"],
    focusNote: "High-accuracy CBT test series and practical live tech & aptitude batches for students across Maharashtra.",
    cities: ["Mumbai", "Pune", "Nagpur", "Nashik", "Thane", "Navi Mumbai", "Chhatrapati Sambhajinagar", "Solapur", "Kolhapur", "Amravati", "Jalgaon"],
  },
  {
    slug: "gujarat",
    name: "Gujarat",
    region: "West India",
    languages: "English & Hindi",
    popularExams: ["GPSC Class 1-2", "Gujarat Police", "GSSSB CCE", "SSC CGL", "IBPS Clerk", "HTML, CSS & JS"],
    focusNote: "Modern proctored mock tests and live interactive coding & exam prep classes for Gujarat college students.",
    cities: ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar", "Bhavnagar", "Jamnagar", "Junagadh", "Anand"],
  },
  {
    slug: "haryana",
    name: "Haryana",
    region: "North India",
    languages: "English & Hindi (Bilingual)",
    popularExams: ["HSSC CET", "HPSC HCS", "Haryana Police", "SSC CGL & CPO", "RRB Group D", "Web Development"],
    focusNote: "Daily SSC CGL 50-question practice and strict proctored online exams for Haryana aspirants.",
    cities: ["Gurugram", "Faridabad", "Rohtak", "Hisar", "Karnal", "Panipat", "Ambala", "Sonipat", "Kurukshetra", "Panchkula"],
  },
  {
    slug: "punjab",
    name: "Punjab",
    region: "North India",
    languages: "English & Hindi",
    popularExams: ["PPSC", "PSSSB", "Punjab Police", "SSC CGL & CHSL", "IBPS & SBI", "JavaScript & Coding"],
    focusNote: "Structured live batches, recorded replays, and timed online mock exams for students across Punjab.",
    cities: ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda", "Mohali", "Pathankot", "Hoshiarpur"],
  },
  {
    slug: "jharkhand",
    name: "Jharkhand",
    region: "East India",
    languages: "English & Hindi (Bilingual)",
    popularExams: ["JPSC", "JSSC CGL", "Jharkhand Police", "SSC CHSL & MTS", "RRB NTPC", "Web Fundamentals"],
    focusNote: "Bilingual reasoning, GK, and quantitative mock series with live teacher guidance for Jharkhand learners.",
    cities: ["Ranchi", "Jamshedpur", "Dhanbad", "Bokaro", "Hazaribagh", "Deoghar"],
  },
  {
    slug: "west-bengal",
    name: "West Bengal",
    region: "East India",
    languages: "English & Hindi",
    popularExams: ["WBCS / WBPSC", "KP & WB Police", "SSC CGL & MTS", "RRB NTPC & ALP", "IBPS Banking", "Full-Stack Web Dev"],
    focusNote: "Accurate All-India ranking mock tests and interactive live courses for West Bengal college students.",
    cities: ["Kolkata", "Siliguri", "Durgapur", "Asansol", "Howrah", "Kharagpur", "Bardhaman"],
  },
  {
    slug: "karnataka",
    name: "Karnataka",
    region: "South India",
    languages: "English & Hindi",
    popularExams: ["KPSC KAS", "Karnataka Police", "IBPS & RBI Grade B", "SSC CGL", "RRB NTPC", "HTML, CSS & JavaScript"],
    focusNote: "Hands-on live programming classes and competitive CBT mock series for Bengaluru and Karnataka students.",
    cities: ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi", "Belagavi", "Kalaburagi", "Shivamogga", "Tumakuru"],
  },
  {
    slug: "telangana",
    name: "Telangana",
    region: "South India",
    languages: "English & Hindi",
    popularExams: ["TSPSC Group 1-4", "Telangana Police SI", "SSC CGL & CHSL", "RRB NTPC", "Banking Exams", "Frontend Engineering"],
    focusNote: "Proctored online mock tests and interactive live faculty batches across Hyderabad and Telangana.",
    cities: ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar", "Khammam", "Secunderabad"],
  },
  {
    slug: "andhra-pradesh",
    name: "Andhra Pradesh",
    region: "South India",
    languages: "English & Hindi",
    popularExams: ["APPSC Group 1-2", "AP Police", "SSC CGL & CHSL", "RRB NTPC & JE", "IBPS Banking", "Web Development"],
    focusNote: "All-India benchmarked CBT mock tests and daily live interactive sessions for Andhra Pradesh students.",
    cities: ["Visakhapatnam", "Vijayawada", "Tirupati", "Guntur", "Nellore", "Kurnool", "Rajahmundry", "Kakinada"],
  },
  {
    slug: "tamil-nadu",
    name: "Tamil Nadu",
    region: "South India",
    languages: "English & Hindi",
    popularExams: ["TNPSC Group 1-4", "SSC CGL & CHSL", "RRB NTPC & Group D", "IBPS & SBI", "Frontend Web Skills"],
    focusNote: "Strict proctored online exam practice and interactive live courses for Tamil Nadu college aspirants.",
    cities: ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem", "Tirunelveli", "Vellore", "Erode"],
  },
  {
    slug: "kerala",
    name: "Kerala",
    region: "South India",
    languages: "English & Hindi",
    popularExams: ["Kerala PSC", "SSC CGL & CHSL", "RRB NTPC", "IBPS PO & Clerk", "Web Development"],
    focusNote: "Clean, fast online mock exams with instant answer keys and live interactive classes across Kerala.",
    cities: ["Kochi", "Thiruvananthapuram", "Kozhikode", "Thrissur", "Kollam", "Kannur", "Palakkad"],
  },
  {
    slug: "odisha",
    name: "Odisha",
    region: "East India",
    languages: "English & Hindi",
    popularExams: ["OPSC OAS", "OSSC & OSSSC", "Odisha Police", "SSC CGL", "RRB NTPC", "Computer & Coding"],
    focusNote: "Reliable mobile-friendly live classes and timed CBT test series for aspirants across Odisha.",
    cities: ["Bhubaneswar", "Cuttack", "Rourkela", "Berhampur", "Sambalpur", "Balasore"],
  },
  {
    slug: "chhattisgarh",
    name: "Chhattisgarh",
    region: "Central India",
    languages: "English & Hindi (Bilingual)",
    popularExams: ["CGPSC", "CG Vyapam", "CG Police", "SSC CGL & MTS", "RRB NTPC", "Web Basics"],
    focusNote: "Bilingual mock assessments and live interactive online courses designed for Chhattisgarh students.",
    cities: ["Raipur", "Bilaspur", "Durg", "Bhilai", "Korba", "Rajnandgaon"],
  },
  {
    slug: "uttarakhand",
    name: "Uttarakhand",
    region: "North India",
    languages: "English & Hindi (Bilingual)",
    popularExams: ["UKPSC", "UKSSSC", "Uttarakhand Police", "SSC CGL & CPO", "CDS & AFCAT", "Coding Courses"],
    focusNote: "Daily aptitude quizzes and interactive live batches built for students across Uttarakhand.",
    cities: ["Dehradun", "Haridwar", "Haldwani", "Roorkee", "Nainital", "Rishikesh"],
  },
  {
    slug: "himachal-pradesh",
    name: "Himachal Pradesh",
    region: "North India",
    languages: "English & Hindi (Bilingual)",
    popularExams: ["HPPSC HAS", "HP Police", "SSC CGL & CHSL", "RRB NTPC", "Banking & Coding"],
    focusNote: "Low-bandwidth friendly live classes and CBT mock tests accessible from anywhere in Himachal Pradesh.",
    cities: ["Shimla", "Dharamshala", "Mandi", "Solan", "Hamirpur", "Kangra"],
  },
  {
    slug: "assam",
    name: "Assam",
    region: "Northeast India",
    languages: "English & Hindi",
    popularExams: ["APSC CCE", "ADRE", "Assam Police", "SSC CGL & MTS", "RRB NTPC", "Web Development"],
    focusNote: "All-India rank mock exams and live teacher-led classes supporting students across Assam.",
    cities: ["Guwahati", "Dibrugarh", "Silchar", "Jorhat", "Tezpur", "Nagaon"],
  },
  {
    slug: "jammu-and-kashmir",
    name: "Jammu & Kashmir",
    region: "North India",
    isUT: true,
    languages: "English & Hindi",
    popularExams: ["JKPSC KAS", "JKSSB", "JK Police", "SSC CGL & CHSL", "Banking", "Web Coding"],
    focusNote: "Reliable online test series and mobile-ready live classes built for Jammu & Kashmir aspirants.",
    cities: ["Srinagar", "Jammu", "Anantnag", "Baramulla", "Udhampur"],
  },
  {
    slug: "chandigarh",
    name: "Chandigarh",
    region: "North India",
    isUT: true,
    languages: "English & Hindi",
    popularExams: ["SSC CGL & CPO", "Punjab & Haryana PCS", "Banking PO", "Teaching Exams", "Full-Stack Web"],
    focusNote: "Proctored online mock exams and live interactive courses tailored for Chandigarh Tricity students.",
    cities: ["Chandigarh Sector 17", "Chandigarh Sector 34"],
  },
  {
    slug: "goa",
    name: "Goa",
    region: "West India",
    languages: "English & Hindi",
    popularExams: ["GPSC Goa", "Goa Police", "SSC CGL", "Banking Exams", "HTML, CSS & JavaScript"],
    focusNote: "Modern CBT mock tests and interactive live web development batches for Goa students.",
    cities: ["Panaji", "Margao", "Vasco da Gama", "Mapusa"],
  },
  {
    slug: "tripura",
    name: "Tripura",
    region: "Northeast India",
    languages: "English & Hindi",
    popularExams: ["TPSC", "SSC CGL & MTS", "RRB NTPC", "IBPS Banking", "Computer Skills"],
    focusNote: "Accessible online mock tests and live interactive coaching for students across Tripura.",
    cities: ["Agartala", "Udaipur Tripura", "Dharmanagar"],
  },
  {
    slug: "manipur",
    name: "Manipur",
    region: "Northeast India",
    languages: "English & Hindi",
    popularExams: ["MPSC Manipur", "SSC CGL & CHSL", "Banking Exams", "RRB NTPC"],
    focusNote: "Timed CBT test series and structured live classes supporting students across Manipur.",
    cities: ["Imphal", "Churachandpur", "Thoubal"],
  },
  {
    slug: "meghalaya",
    name: "Meghalaya",
    region: "Northeast India",
    languages: "English & Hindi",
    popularExams: ["MPSC Meghalaya", "SSC CGL & CHSL", "Banking", "Digital Skills"],
    focusNote: "Mobile-first live classes and daily quiz challenges built for aspirants in Meghalaya.",
    cities: ["Shillong", "Tura"],
  },
  {
    slug: "arunachal-pradesh",
    name: "Arunachal Pradesh",
    region: "Northeast India",
    languages: "English & Hindi",
    popularExams: ["APPSC Arunachal", "APSSB", "SSC CGL", "Banking Exams"],
    focusNote: "Flexible online mock exams and recorded live class replays for Arunachal Pradesh students.",
    cities: ["Itanagar", "Naharlagun", "Pasighat"],
  },
  {
    slug: "nagaland",
    name: "Nagaland",
    region: "Northeast India",
    languages: "English & Hindi",
    popularExams: ["NPSC", "NSSB", "SSC CGL & MTS", "Banking Exams"],
    focusNote: "Daily online quiz practice and live faculty mentoring accessible across Nagaland.",
    cities: ["Kohima", "Dimapur", "Mokokchung"],
  },
  {
    slug: "mizoram",
    name: "Mizoram",
    region: "Northeast India",
    languages: "English & Hindi",
    popularExams: ["MPSC Mizoram", "SSC CGL & CHSL", "Banking & Aptitude"],
    focusNote: "Online proctored test series and live interactive classes built for Mizoram aspirants.",
    cities: ["Aizawl", "Lunglei"],
  },
  {
    slug: "sikkim",
    name: "Sikkim",
    region: "Northeast India",
    languages: "English & Hindi",
    popularExams: ["SPSC Sikkim", "SSC CGL", "Banking & Railway Exams"],
    focusNote: "Low-data friendly online tests and structured live batches for Sikkim students.",
    cities: ["Gangtok", "Namchi"],
  },
  {
    slug: "puducherry",
    name: "Puducherry",
    region: "South India",
    isUT: true,
    languages: "English & Hindi",
    popularExams: ["Puducherry Govt Exams", "SSC CGL", "RRB NTPC", "IBPS Banking"],
    focusNote: "Timed CBT practice and live interactive batches for students across Puducherry.",
    cities: ["Karaikal"],
  },
  {
    slug: "ladakh",
    name: "Ladakh",
    region: "North India",
    isUT: true,
    languages: "English & Hindi",
    popularExams: ["LAHDC & UT Exams", "SSC CGL & MTS", "Banking & Aptitude"],
    focusNote: "Lightweight mobile-friendly live classes and daily practice tests for Ladakh learners.",
    cities: ["Leh", "Kargil"],
  },
  {
    slug: "andaman-and-nicobar",
    name: "Andaman & Nicobar Islands",
    region: "South India",
    isUT: true,
    languages: "English & Hindi",
    popularExams: ["A&N Administration Exams", "SSC CGL", "Banking & Coding"],
    focusNote: "Accessible online mock tests and live class replays supporting Andaman & Nicobar learners.",
    cities: ["Port Blair"],
  },
  {
    slug: "dadra-and-nagar-haveli-and-daman-and-diu",
    name: "Dadra & Nagar Haveli and Daman & Diu",
    region: "West India",
    isUT: true,
    languages: "English & Hindi",
    popularExams: ["UT Administration Exams", "SSC CGL", "IBPS Banking", "Web Skills"],
    focusNote: "Interactive live batches and timed CBT practice for Daman, Diu, and Silvassa students.",
    cities: ["Silvassa", "Daman", "Diu"],
  },
  {
    slug: "lakshadweep",
    name: "Lakshadweep",
    region: "South India",
    isUT: true,
    languages: "English & Hindi",
    popularExams: ["UT Exams", "SSC CGL & MTS", "IBPS Banking"],
    focusNote: "Audio-saver live sessions and online test series built for students across Lakshadweep.",
    cities: ["Kavaratti"],
  },
];

export function slugifyLocation(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildAllLocations(): IndiaLocation[] {
  const list: IndiaLocation[] = [];
  const seen = new Set<string>();

  for (const st of INDIA_STATES_AND_UTS) {
    if (!seen.has(st.slug)) {
      seen.add(st.slug);
      list.push({
        slug: st.slug,
        name: st.name,
        type: "state",
        isUT: st.isUT,
        stateName: st.name,
        stateSlug: st.slug,
        region: st.region,
        languages: st.languages,
        popularExams: st.popularExams,
        focusNote: st.focusNote,
      });
    }

    for (const cityName of st.cities) {
      const citySlug = slugifyLocation(cityName);
      if (!citySlug || seen.has(citySlug)) continue;
      seen.add(citySlug);
      list.push({
        slug: citySlug,
        name: cityName,
        type: "city",
        stateName: st.name,
        stateSlug: st.slug,
        region: st.region,
        languages: st.languages,
        popularExams: st.popularExams,
        focusNote: `${st.focusNote} Tailored for students joining online from ${cityName}, ${st.name}.`,
      });
    }
  }

  return list;
}

export const ALL_INDIA_LOCATIONS: IndiaLocation[] = buildAllLocations();

const LOCATION_MAP = new Map<string, IndiaLocation>(
  ALL_INDIA_LOCATIONS.map((loc) => [loc.slug, loc])
);

export function getLocationBySlug(slug: string): IndiaLocation | null {
  const clean = decodeURIComponent(slug).trim().toLowerCase();
  return LOCATION_MAP.get(clean) ?? null;
}

export function getCitiesForState(stateSlug: string): IndiaLocation[] {
  return ALL_INDIA_LOCATIONS.filter(
    (loc) => loc.type === "city" && loc.stateSlug === stateSlug
  );
}

export function getNearbyLocations(loc: IndiaLocation, limit = 12): IndiaLocation[] {
  if (loc.type === "state") {
    return getCitiesForState(loc.stateSlug).slice(0, limit);
  }
  return ALL_INDIA_LOCATIONS.filter(
    (item) =>
      item.slug !== loc.slug &&
      (item.stateSlug === loc.stateSlug || item.region === loc.region)
  )
    .sort((a, b) => {
      const aSame = a.stateSlug === loc.stateSlug ? 0 : 1;
      const bSame = b.stateSlug === loc.stateSlug ? 0 : 1;
      return aSame - bSame;
    })
    .slice(0, limit);
}

export const FEATURED_CITY_SLUGS = [
  "delhi",
  "lucknow",
  "patna",
  "jaipur",
  "bhopal",
  "indore",
  "mumbai",
  "pune",
  "ahmedabad",
  "bengaluru",
  "hyderabad",
  "chennai",
  "kolkata",
  "bhubaneswar",
  "ranchi",
  "guwahati",
  "chandigarh",
  "dehradun",
  "kochi",
  "prayagraj",
  "kota",
  "varanasi",
  "nagpur",
  "surat",
] as const;
