import QRCode from "qrcode";

export interface UpiPaymentParams {
  upiId: string;
  payeeName: string;
  amount?: number;
  note?: string;
}

/**
 * Builds an NPCI-compliant UPI URI.
 * IMPORTANT: Do NOT use URLSearchParams for `pa` because it encodes `@` as `%40`,
 * which strict UPI apps (PhonePe, Paytm, BHIM, GPay) reject as "Invalid QR / UPI ID".
 */
export function buildUpiUri({ upiId, payeeName, amount, note }: UpiPaymentParams): string {
  const cleanPa = upiId.trim().replace(/\s+/g, "");
  const cleanPn = payeeName.trim().slice(0, 80);
  const parts: string[] = [
    `pa=${cleanPa}`,
    `pn=${encodeURIComponent(cleanPn)}`,
  ];
  if (typeof amount === "number" && amount > 0) {
    parts.push(`am=${amount.toFixed(2)}`);
  }
  parts.push("cu=INR");
  if (note && note.trim()) {
    const safeNote = note.trim().replace(/[^a-zA-Z0-9 ._\-]/g, "").slice(0, 50);
    if (safeNote) {
      parts.push(`tn=${encodeURIComponent(safeNote)}`);
    }
  }
  return `upi://pay?${parts.join("&")}`;
}

const qrCache = new Map<string, string>();
const MAX_QR_CACHE = 100;

export async function generateUpiQrDataUrl(params: UpiPaymentParams): Promise<string> {
  const uri = buildUpiUri(params);
  const cached = qrCache.get(uri);
  if (cached) return cached;

  const dataUrl = await QRCode.toDataURL(uri, {
    errorCorrectionLevel: "M",
    margin: 4,
    width: 400,
    color: {
      dark: "#000000",
      light: "#FFFFFF",
    },
  });

  if (qrCache.size >= MAX_QR_CACHE) {
    const oldestKey = qrCache.keys().next().value;
    if (oldestKey) qrCache.delete(oldestKey);
  }
  qrCache.set(uri, dataUrl);
  return dataUrl;
}

export function resolveUpiAmount(
  settings: { upiAmountMode?: "EXAM_AUTO" | "CUSTOM"; upiCustomAmount?: number },
  examFee: number
): number {
  if (
    settings.upiAmountMode === "CUSTOM" &&
    typeof settings.upiCustomAmount === "number" &&
    settings.upiCustomAmount >= 0
  ) {
    return settings.upiCustomAmount;
  }
  return examFee;
}
