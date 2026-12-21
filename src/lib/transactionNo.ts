/** Transaction numbers of wallet payments (KBZPay, WavePay, AYA Pay). */

/**
 * "၀၁၀၀ 1234-5678" → "010012345678", so the same number always matches however it was typed.
 * Must match private.clean_transaction_no() in the database.
 */
export const cleanTransactionNo = (no: string) =>
  no.replace(/[၀-၉]/g, (d) => String(d.charCodeAt(0) - 0x1040)).replace(/[^0-9A-Za-z]/g, '').toUpperCase();

/** Whether a cleaned number has a believable length. */
export const isTransactionNo = (no: string) => no.length >= 4 && no.length <= 40;
