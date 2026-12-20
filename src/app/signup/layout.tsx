import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Sign Up",
  description:
    "Create your free Apex Scholar Arena student account with just your basic details. Manage your profile, browse exams, apply anytime, and track scorecards from your dashboard.",
  path: "/signup",
});

export default function SignupLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
