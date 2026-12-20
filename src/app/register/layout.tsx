import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Create Student Account",
  description:
    "Sign up for Apex Scholar Arena in seconds with your basic details. Manage your profile, apply for competitive exams, and access exam-wise scorecards from your dashboard.",
  path: "/register",
});

export default function RegisterLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
