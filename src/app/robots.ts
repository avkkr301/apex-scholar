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
          "/daily-quiz",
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
        disallow: ["/admin", "/dashboard", "/exam/", "/api/"],
      },
    ],
    ...(siteUrl ? { sitemap: `${siteUrl}/sitemap.xml` } : {}),
  };
}
