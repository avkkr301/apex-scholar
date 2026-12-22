import { listContactMessages } from "@/lib/repo";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const messages = await listContactMessages();
    const counts = {
      total: messages.length,
      new: messages.filter((m) => m.status === "NEW").length,
      inReview: messages.filter((m) => m.status === "IN_REVIEW").length,
      resolved: messages.filter((m) => m.status === "RESOLVED").length,
    };
    return jsonNoStore({ messages, counts });
  } catch (err) {
    return jsonNoStore(
      { error: err instanceof Error ? err.message : "Failed to load messages." },
      { status: 500 }
    );
  }
}
