import { getSession } from "@/lib/session";
import { jsonNoStore } from "@/lib/auth-guards";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return jsonNoStore({ user: null });
  }
  return jsonNoStore({
    user: {
      id: session.userId,
      role: session.role,
      email: session.email,
      name: session.name,
    },
  });
}
