/**
 * This phone's id: a random id made once and kept on the phone. Check-ins send it so the gym can see
 * when one account checks in from more than one phone (someone else using it). It says nothing about
 * the phone itself, and signing out keeps it.
 */
const KEY = 'gymo-device';

export function deviceId(): string {
  let id = localStorage.getItem(KEY);
  if (!id || id.length < 8 || id.length > 64) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}
