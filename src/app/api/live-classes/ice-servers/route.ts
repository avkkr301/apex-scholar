import { jsonNoStore, requireAuth } from "@/lib/auth-guards";

const DEFAULT_STUN: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
];

// 5-minute in-memory cache so joining students never wait on an external Metered API call
let _cachedIce: { servers: RTCIceServer[]; turnConfigured: boolean; expiresAt: number } | null = null;
const CACHE_TTL_MS = 5 * 60_000;

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  if (_cachedIce && Date.now() < _cachedIce.expiresAt) {
    return jsonNoStore({
      iceServers: _cachedIce.servers,
      turnConfigured: _cachedIce.turnConfigured,
    });
  }

  const iceServers: RTCIceServer[] = [...DEFAULT_STUN];
  let turnConfigured = false;

  // Option 1: Metered.ca Open Relay / Dynamic TURN API (server-side, 2.5s timeout!)
  const meteredDomain = process.env.METERED_DOMAIN?.trim();
  const meteredKey = process.env.METERED_API_KEY?.trim();
  if (meteredDomain && meteredKey) {
    try {
      const cleanDomain = meteredDomain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
      const res = await fetch(
        `https://${cleanDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
        {
          cache: "no-store",
          signal: AbortSignal.timeout(2500),
        }
      );
      if (res.ok) {
        const list = (await res.json()) as RTCIceServer[];
        if (Array.isArray(list) && list.length > 0) {
          iceServers.push(...list);
          turnConfigured = true;
        }
      }
    } catch {
      // Fast fallback to static env or STUN — never stall joining!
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

  _cachedIce = {
    servers: iceServers,
    turnConfigured,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return jsonNoStore({ iceServers, turnConfigured });
}
