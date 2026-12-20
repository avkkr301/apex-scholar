import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Student Dashboard",
  description:
    "Manage your registered exams, launch proctored tests, and access your permanent rank cards and answer-key analytics.",
  noIndex: true,
  noFollow: true,
});

export default function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
