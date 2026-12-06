import QRCode from 'qrcode';

/** Produce a standards-compliant QR image that phone cameras can decode. */
export async function generateQRDataURL(value: string, size: number = 200): Promise<string> {
  return QRCode.toDataURL(value, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#ffffff' },
  });
}

/** Build a scanner-friendly HTTPS route instead of a non-routable biochain:// URI. */
export function buildVerificationUrl(path: string, params: Record<string, string>): string {
  const origin = typeof window === 'undefined' ? 'https://biochain.demo' : window.location.origin;
  const url = new URL(path, origin);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  return url.toString();
}
