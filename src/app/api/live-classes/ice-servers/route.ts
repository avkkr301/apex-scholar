import { jsonNoStore, requireAuth } from "@/lib/auth-guards";

const DEFAULT_STUN: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
];

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const iceServers: RTCIceServer[] = [...DEFAULT_STUN];
  let turnConfigured = false;

  // Option 1: Metered.ca Open Relay / Dynamic TURN API (keeps API key server-side!)
  const meteredDomain = process.env.METERED_DOMAIN?.trim();
  const meteredKey = process.env.METERED_API_KEY?.trim();
  if (meteredDomain && meteredKey) {
    try {
      const cleanDomain = meteredDomain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
      const res = await fetch(
        `https://${cleanDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const list = (await res.json()) as RTCIceServer[];
        if (Array.isArray(list) && list.length > 0) {
          iceServers.push(...list);
          turnConfigured = true;
        }
      }
    } catch {
      // Fallback safely to static env or STUN
    }
  }

  // Option 2: Static TURN URL (coturn / Cloudflare / Twilio / ExpressTURN)
  const turnUrl =
    process.env.TURN_URL?.trim() || process.env.NEXT_PUBLIC_TURN_URL?.trim();
  if (turnUrl && !turnConfigured) {
    const urls = turnUrl
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls,
        username:
          process.env.TURN_USERNAME?.trim() ||
          process.env.NEXT_PUBLIC_TURN_USERNAME?.trim() ||
          undefined,
        credential:
          process.env.TURN_CREDENTIAL?.trim() ||
          process.env.NEXT_PUBLIC_TURN_CREDENTIAL?.trim() ||
          undefined,
      });
      turnConfigured = true;
    }
  }

  return jsonNoStore({ iceServers, turnConfigured });
}
