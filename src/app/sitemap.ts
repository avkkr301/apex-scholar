import type { MetadataRoute } from "next";
import { listExams } from "@/lib/repo";
import { getConfiguredSiteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getConfiguredSiteUrl();
  const lastModified = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/exams`, lastModified, changeFrequency: "daily", priority: 0.95 },
    { url: `${baseUrl}/daily-quiz`, lastModified, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/signup`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/practice`, lastModified, changeFrequency: "weekly", priority: 0.85 },
    { url: `${baseUrl}/guides`, lastModified, changeFrequency: "weekly", priority: 0.85 },
    { url: `${baseUrl}/faq`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${baseUrl}/about`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/contact`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/status`, lastModified, changeFrequency: "weekly", priority: 0.6 },
    { url: `${baseUrl}/privacy-policy`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/terms`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/refund-policy`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/disclaimer`, lastModified, changeFrequency: "monthly", priority: 0.5 },
  ];

  let examEntries: MetadataRoute.Sitemap = [];
  try {
    const exams = await listExams();
    examEntries = exams
      .filter((e) => e.visibleOnLanding && e.status !== "ARCHIVED")
      .map((e) => ({
        url: `${baseUrl}/exams/${encodeURIComponent(e.code.toLowerCase())}`,
        lastModified: new Date(e.updatedAt || lastModified),
        changeFrequency: e.status === "LIVE" || e.status === "UPCOMING" ? "daily" : "monthly",
        priority: 0.9,
      }));
  } catch {
    examEntries = [];
  }

  return [...staticPages, ...examEntries];
}
