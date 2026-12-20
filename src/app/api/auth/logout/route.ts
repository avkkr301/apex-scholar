import { clearSessionCookie } from "@/lib/session";
import { jsonNoStore } from "@/lib/auth-guards";

export async function POST() {
  await clearSessionCookie();
  return jsonNoStore({ ok: true });
}
