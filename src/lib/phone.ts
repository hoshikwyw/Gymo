/** Myanmar phone helpers. Local numbers look like "09 xxx xxx xxx"; international is +959xxxxxxxx. */

const digits = (phone: string) => phone.replace(/\D/g, '');

/** "09 250 111 222" → "+959250111222" */
export const toIntl = (phone: string) => {
  const d = digits(phone);
  if (d.startsWith('959')) return `+${d}`;
  if (d.startsWith('09')) return `+95${d.slice(1)}`;
  return `+${d}`;
};

/**
 * Digits starting with 959, for matching numbers however they were typed.
 * Must match private.phone_key() in the database.
 */
export const phoneKey = (phone: string) => {
  const d = digits(phone);
  return d.startsWith('09') ? `959${d.slice(2)}` : d;
};

/** A Myanmar mobile number: 09 followed by 7 to 9 digits (or the same with +95). */
export const isMyanmarMobile = (phone: string) => /^959\d{7,9}$/.test(phoneKey(phone));

/**
 * Accounts sign in with phone + password. Supabase's password login needs an email (phone login
 * needs paid SMS), so each phone gets an internal address that is never shown or mailed.
 */
export const loginEmail = (phone: string) => `${phoneKey(phone)}@phone.gymo.app`;

export const telLink =(phone: string) => `tel:${digits(phone)}`;

/** Opens the SMS app with the message filled in (`?body=` works on Android and current iOS). */
export const smsLink = (phone: string, body: string) => `sms:${digits(phone)}?body=${encodeURIComponent(body)}`;

/** One SMS to several people: Android's SMS app takes the numbers separated by commas. */
export const smsLinkMany = (phones: string[], body: string) =>
  `sms:${phones.map(digits).join(',')}?body=${encodeURIComponent(body)}`;

/** Opens a Viber chat with the number (Viber is the most used messenger in Myanmar). */
export const viberLink = (phone: string) => `viber://chat?number=${encodeURIComponent(toIntl(phone))}`;
