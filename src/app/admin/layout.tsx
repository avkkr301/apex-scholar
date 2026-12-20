import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Admin Portal",
  description: "Administrative console for managing exams, payments, questions, and results.",
  noIndex: true,
  noFollow: true,
});

export default function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
