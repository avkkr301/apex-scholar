import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Track Registration Status",
  description:
    "Check your exam registration approval status and re-upload your UPI payment screenshot anytime using your registered details.",
  path: "/status",
});

export default function StatusLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
