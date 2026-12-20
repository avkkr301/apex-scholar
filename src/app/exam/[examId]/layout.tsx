import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Proctored Exam",
  description: "Fullscreen anti-cheat competitive examination session.",
  noIndex: true,
  noFollow: true,
});

export default function ExamLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
