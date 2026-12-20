import { readDb, sanitizeUser } from "@/lib/db";
import { getSession } from "@/lib/session";
import { jsonNoStore } from "@/lib/auth-guards";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return jsonNoStore({ user: null });
  }
  const db = readDb();
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    return jsonNoStore({ user: null });
  }
  return jsonNoStore({ user: sanitizeUser(user) });
}
