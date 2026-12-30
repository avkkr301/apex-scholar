import type { MetadataRoute } from "next";
import { getSupabaseAdmin } from "@/lib/supabase";
import { listExams } from "@/lib/repo";
import { ALL_INDIA_LOCATIONS } from "@/lib/india-locations";
import { EXAM_TOPICS } from "@/lib/exam-topics";
import { getConfiguredSiteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getConfiguredSiteUrl();
  const lastModified = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/locations`, lastModified, changeFrequency: "weekly", priority: 0.95 },
    { url: `${baseUrl}/mock-test`, lastModified, changeFrequency: "weekly", priority: 0.95 },
    { url: `${baseUrl}/exams`, lastModified, changeFrequency: "daily", priority: 0.95 },
    { url: `${baseUrl}/daily-quiz`, lastModified, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/live/check`, lastModified, changeFrequency: "monthly", priority: 0.7 },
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

  let courseEntries: MetadataRoute.Sitemap = [];
  try {
    const sb = getSupabaseAdmin();
    const { data: courses } = await sb
      .from("courses")
      .select("code, updated_at")
      .eq("visible_to_students", true);
    courseEntries = (courses ?? []).map((c) => ({
      url: `${baseUrl}/courses/${encodeURIComponent(String(c.code ?? "").toLowerCase())}`,
      lastModified: new Date(String(c.updated_at ?? lastModified)),
      changeFrequency: "weekly",
      priority: 0.9,
    }));
  } catch {
    courseEntries = [];
  }

  // Programmatic India State & City SEO Pages (Online Classes + Online Test Series)
  const classLocationEntries: MetadataRoute.Sitemap = ALL_INDIA_LOCATIONS.map((loc) => ({
    url: `${baseUrl}/online-classes/${encodeURIComponent(loc.slug)}`,
    lastModified,
    changeFrequency: "weekly",
    priority: loc.type === "state" ? 0.85 : 0.78,
  }));

  const testLocationEntries: MetadataRoute.Sitemap = ALL_INDIA_LOCATIONS.map((loc) => ({
    url: `${baseUrl}/online-test-series/${encodeURIComponent(loc.slug)}`,
    lastModified,
    changeFrequency: "weekly",
    priority: loc.type === "state" ? 0.85 : 0.78,
  }));

  const topicEntries: MetadataRoute.Sitemap = EXAM_TOPICS.map((t) => ({
    url: `${baseUrl}/mock-test/${encodeURIComponent(t.slug)}`,
    lastModified,
    changeFrequency: "weekly",
    priority: 0.88,
  }));

  return [
    ...staticPages,
    ...examEntries,
    ...courseEntries,
    ...topicEntries,
    ...classLocationEntries,
    ...testLocationEntries,
  ];
}
