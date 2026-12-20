import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Register for Exam",
  description:
    "Register for upcoming proctored competitive scholarship exams, pay seamlessly via UPI QR, and upload your payment proof for fast verification.",
  path: "/register",
});

export default function RegisterLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
