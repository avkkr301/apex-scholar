export type AnalyticsEventName =
  | "sign_up"
  | "daily_quiz_complete"
  | "exam_enroll"
  | "course_enroll"
  | "pwa_install";

export function trackEvent(
  event: AnalyticsEventName,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === "undefined") return;
  try {
    const win = window as unknown as { dataLayer?: Array<Record<string, unknown>> };
    win.dataLayer = win.dataLayer || [];
    win.dataLayer.push({
      event,
      ...(params ?? {}),
    });
  } catch {
    // non-fatal analytics
  }
}
