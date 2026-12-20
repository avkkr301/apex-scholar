import QRCode from "qrcode";

export interface UpiPaymentParams {
  upiId: string;
  payeeName: string;
  amount?: number;
  note?: string;
}

export function buildUpiUri({ upiId, payeeName, amount, note }: UpiPaymentParams): string {
  const params = new URLSearchParams();
  params.set("pa", upiId.trim());
  params.set("pn", payeeName.trim());
  if (typeof amount === "number" && amount > 0) {
    params.set("am", amount.toFixed(2));
  }
  params.set("cu", "INR");
  if (note && note.trim()) {
    params.set("tn", note.trim().slice(0, 60));
  }
  // Standard NPCI format preserves readable characters without turning spaces into '+'
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
}

const qrCache = new Map<string, string>();
const MAX_QR_CACHE = 100;

export async function generateUpiQrDataUrl(params: UpiPaymentParams): Promise<string> {
  const uri = buildUpiUri(params);
  const cached = qrCache.get(uri);
  if (cached) return cached;

  const dataUrl = await QRCode.toDataURL(uri, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 360,
    color: {
      dark: "#0B1221",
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
