/**
 * The gym's check-in code, as printed under the front-desk QR and encoded in it.
 * 8 characters without look-alikes (no 0/O, 1/I), checked again by the server.
 */
const PREFIX = 'gymo:checkin:';
const CODE = /^[A-HJ-NP-Z2-9]{8}$/;

/** Text inside the QR. The prefix tells our scanner apart from any other QR on the wall. */
export const qrText = (code: string) => `${PREFIX}${code}`;

/** "BAHAN234" → "BAHA N234", easier to read out and type. */
export const formatCode = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/** A code from a scanned QR or typed by hand ("baha-n234" works), or null if it cannot be one. */
export function parseCheckInCode(text: string): string | null {
  let s = text.trim();
  if (s.toLowerCase().startsWith(PREFIX)) s = s.slice(PREFIX.length);
  s = s.replace(/[\s-]/g, '').toUpperCase();
  return CODE.test(s) ? s : null;
}
