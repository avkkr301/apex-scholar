import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Sign In",
  description:
    "Sign in to your Apex Scholar Arena student dashboard to take approved exams, view published rankings, and review answer keys.",
  path: "/login",
  noIndex: true,
});

export default function LoginLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
