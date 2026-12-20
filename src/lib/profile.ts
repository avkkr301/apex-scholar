import type { SafeUser } from "./types";

export const PROFILE_FIELD_CHECKS: { key: keyof SafeUser; label: string }[] = [
  { key: "name", label: "Full Name" },
  { key: "mobile", label: "Mobile Number" },
  { key: "dob", label: "Date of Birth" },
  { key: "gender", label: "Gender" },
  { key: "college", label: "College / University" },
  { key: "course", label: "Course / Degree" },
  { key: "branch", label: "Branch / Stream" },
  { key: "yearSemester", label: "Year / Semester" },
  { key: "rollNo", label: "Roll / Enrollment No." },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
];

export function getMissingProfileFields(user: SafeUser): {
  isComplete: boolean;
  missing: string[];
  completed: number;
  total: number;
  percent: number;
} {
  const missing: string[] = [];
  for (const field of PROFILE_FIELD_CHECKS) {
    const val = user[field.key];
    if (!val || !String(val).trim()) {
      missing.push(field.label);
    }
  }
  const total = PROFILE_FIELD_CHECKS.length;
  const completed = total - missing.length;
  return {
    isComplete: missing.length === 0,
    missing,
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
}
