import { getSession, setSessionCookie } from "@/lib/session";
import { getUserById } from "@/lib/repo";
import { isHttpsRequest, jsonNoStore } from "@/lib/auth-guards";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return jsonNoStore({ user: null });
  }

  // Always read fresh role from Supabase so student <-> teacher role changes apply instantly!
  let role = session.role;
  let name = session.name;
  let email = session.email;
  try {
    const profile = await getUserById(session.userId);
    if (profile) {
      if (profile.role !== role || profile.name !== name) {
        role = profile.role;
        name = profile.name;
        email = profile.email;
        await setSessionCookie(
          { userId: profile.id, role, email, name },
          isHttpsRequest(req)
        );
      }
    }
  } catch {
    // Fallback to cookie claims if DB lookup fails temporarily
  }

  return jsonNoStore({
    user: {
      id: session.userId,
      role,
      email,
      name,
    },
  });
}
