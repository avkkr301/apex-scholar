import type { MetadataRoute } from "next";
import { getConfiguredSiteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getConfiguredSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/exams",
          "/exams/",
          "/courses/",
          "/locations",
          "/online-classes/",
          "/online-test-series/",
          "/mock-test",
          "/mock-test/",
          "/daily-quiz",
          "/live/check",
          "/signup",
          "/register",
          "/status",
          "/practice",
          "/faq",
          "/guides",
          "/about",
          "/contact",
          "/privacy-policy",
          "/terms",
          "/refund-policy",
          "/disclaimer",
        ],
        disallow: ["/admin", "/teacher", "/dashboard", "/exam/", "/live/", "/api/"],
      },
    ],
    ...(siteUrl ? { sitemap: `${siteUrl}/sitemap.xml` } : {}),
  };
}
