import type { Metadata } from "next";

export const SEO_CONFIG = {
  siteName: "Apex Scholar Arena",
  shortName: "Apex Scholar",
  defaultTitle: "Apex Scholar Arena | Proctored Online Mock Exams & Rank Tests",
  description:
    "Strictly proctored online competitive mock exams and skill assessments for college students. Timed CBT interface, All-India rank analytics, detailed solutions, and verified merit certificates.",
  keywords: [
    "Apex Scholar Arena",
    "competitive exams for college students",
    "online mock test platform India",
    "proctored online exam",
    "CBT practice exam",
    "student assessment test",
    "online rank test",
    "merit certificate exam",
    "anti-cheat exam platform",
    "exam preparation analytics",
  ],
  locale: "en_IN",
  themeColor: "#0B1221",
} as const;

function normalizeOrigin(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Returns the configured public production origin when available, or null when unset.
 */
export function getConfiguredSiteUrl(): string | null {
  return (
    normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL) ??
    normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL) ??
    normalizeOrigin(process.env.VERCEL_URL)
  );
}

/**
 * Returns a valid URL instance for Next.js metadataBase without emitting build warnings.
 */
export function getMetadataBase(): URL {
  return new URL(getConfiguredSiteUrl() ?? "http://localhost:3000");
}

export function buildPageMetadata({
  title,
  description,
  path,
  noIndex = false,
  noFollow = false,
}: {
  title: string;
  description: string;
  path?: string;
  noIndex?: boolean;
  noFollow?: boolean;
}): Metadata {
  const configuredUrl = getConfiguredSiteUrl();
  const fullTitle = `${title} | ${SEO_CONFIG.siteName}`;

  return {
    title,
    description,
    ...(path && configuredUrl ? { alternates: { canonical: path } } : {}),
    openGraph: {
      type: "website",
      locale: SEO_CONFIG.locale,
      siteName: SEO_CONFIG.siteName,
      title: fullTitle,
      description,
      ...(path && configuredUrl ? { url: path } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
    },
    ...(noIndex || noFollow
      ? {
          robots: {
            index: !noIndex,
            follow: !noFollow,
            googleBot: {
              index: !noIndex,
              follow: !noFollow,
            },
          },
        }
      : {}),
  };
}
