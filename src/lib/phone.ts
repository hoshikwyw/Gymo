/** Myanmar phone helpers. Local numbers look like "09 xxx xxx xxx"; international is +959xxxxxxxx. */

const digits = (phone: string) => phone.replace(/\D/g, '');

/** "09 250 111 222" → "+959250111222" */
export const toIntl = (phone: string) => {
  const d = digits(phone);
  if (d.startsWith('959')) return `+${d}`;
  if (d.startsWith('09')) return `+95${d.slice(1)}`;
  return `+${d}`;
};

export const telLink = (phone: string) => `tel:${digits(phone)}`;

/** Opens a Viber chat with the number (Viber is the most used messenger in Myanmar). */
export const viberLink = (phone: string) => `viber://chat?number=${encodeURIComponent(toIntl(phone))}`;
