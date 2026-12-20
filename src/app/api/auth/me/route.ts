import { getUserById } from "@/lib/repo";
import { getSession } from "@/lib/session";
import { jsonNoStore } from "@/lib/auth-guards";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return jsonNoStore({ user: null });
  }
  try {
    const user = await getUserById(session.userId);
    return jsonNoStore({ user });
  } catch {
    return jsonNoStore({ user: null });
  }
}
