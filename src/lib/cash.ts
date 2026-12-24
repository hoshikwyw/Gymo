/** Helpers for the daily cash close (src/pages/owner/CashDrawer.tsx). */
import { formatDate, todayKey } from './dates';
import { formatClock } from './timetable';

/** The kyat notes a drawer holds, biggest first, for counting by notes. */
export const NOTES = [10000, 5000, 1000, 500, 200, 100] as const;

/** What notes of each kind add up to. Blank or odd counts are ignored. */
export const notesTotal = (counts: Record<number, number>) =>
  NOTES.reduce((sum, n) => sum + n * (Number.isInteger(counts[n]) && counts[n] > 0 ? counts[n] : 0), 0);

/** Whether a count matched, or came out short or over. */
export const differenceKind = (difference: number) => (difference === 0 ? 'match' : difference < 0 ? 'short' : 'over');

/** "Today · 6:05 PM", or "23 Dec 2026 · 6:05 PM". `todayWord` is the translated "Today". */
export function closeTime(iso: string, lang: string, todayWord: string) {
  const d = new Date(iso);
  const time = formatClock(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, lang);
  return `${todayKey(d) === todayKey() ? todayWord : formatDate(iso, lang)} · ${time}`;
}
