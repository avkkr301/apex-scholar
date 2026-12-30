import type { Metadata } from "next";

export const SEO_CONFIG = {
  siteName: "Apex Scholar Arena",
  shortName: "Apex Scholar",
  siteUrl: "https://apex-scholar.structurecrm.me",
  defaultTitle:
    "Apex Scholar Arena | Live Online Classes, Daily 50-Q SSC Quiz & Proctored Mock Tests",
  description:
    "India's student learning arena for live interactive online classes, bilingual EN/Hindi proctored CBT mock tests, and a free Daily 50-Question SSC CGL quiz. Real-time rankings, detailed solutions, session replays, and verified certificates.",
  keywords: [
    "Apex Scholar Arena",
    "online classes India",
    "live online courses India",
    "interactive live classroom",
    "online test series India",
    "SSC CGL online test series",
    "SSC CHSL mock test",
    "RRB NTPC CBT 1 mock test",
    "IBPS PO clerk online test",
    "competitive exams for college students",
    "online mock test platform India",
    "proctored online exam",
    "CBT practice exam",
    "bilingual Hindi English mock test",
    "daily 50 question SSC quiz",
    "free daily GK reasoning quiz",
    "HTML CSS JavaScript live course",
    "React Redux live online course",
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
 * Returns the canonical public production origin (`NEXT_PUBLIC_SITE_URL` when set,
 * otherwise `https://apex-scholar.structurecrm.me`).
 */
export function getConfiguredSiteUrl(): string {
  return normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL) ?? SEO_CONFIG.siteUrl;
}

/**
 * Returns a valid URL instance for Next.js metadataBase without emitting build warnings.
 */
export function getMetadataBase(): URL {
  return new URL(getConfiguredSiteUrl());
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
