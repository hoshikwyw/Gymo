/** How busy is it now: quiet, not too busy or busy, the usual busy hours and a quieter time later. */
import type { BusyNow } from '../data/types';

export type BusyLevel = 'quiet' | 'normal' | 'busy';

/** The usual busiest hour must have at least this many visits for the levels to mean anything. */
const ENOUGH = 1;

const peakOf = (b: BusyNow) => Math.max(0, ...b.hours);

/**
 * Now against the usual busiest hour of the day (visits in 90 minutes, so per hour it is two thirds).
 * Null without enough visits in the last four weeks to compare.
 */
export function busyLevel(b: BusyNow): BusyLevel | null {
  const peak = peakOf(b);
  if (peak < ENOUGH) return null;
  const ratio = b.now / 1.5 / peak;
  return ratio < 0.35 ? 'quiet' : ratio < 0.75 ? 'normal' : 'busy';
}

/** The hours the gym usually has visitors on this weekday (and the hour it is now), first to last. */
export function openHours(b: BusyNow) {
  const used = b.hours.map((v, h) => (v > 0 ? h : -1)).filter((h) => h >= 0);
  if (used.length === 0) return [];
  const from = Math.min(used[0], b.hour);
  const to = Math.max(used[used.length - 1], b.hour);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** The usual busiest hour, or null. */
export function peakHour(b: BusyNow) {
  const peak = peakOf(b);
  return peak >= ENOUGH ? b.hours.indexOf(peak) : null;
}

/** A later hour today that is usually at most half as busy as the busiest, or null. */
export function quieterLater(b: BusyNow) {
  const peak = peakOf(b);
  if (peak < ENOUGH) return null;
  const last = openHours(b).at(-1) ?? 0;
  for (let h = b.hour + 1; h <= last; h++) if (b.hours[h] > 0 && b.hours[h] <= peak / 2) return h;
  return null;
}

/** "6 pm" in English, "18:00" in Burmese (like the reports). */
export const formatHour = (h: number, lang: string) => {
  if (lang === 'my') return `${String(h % 24).padStart(2, '0')}:00`;
  const hh = h % 24;
  // A no-break space keeps "8 pm" on one line.
  return hh === 0 ? '12\u00a0am' : hh < 12 ? `${hh}\u00a0am` : hh === 12 ? '12\u00a0pm' : `${hh - 12}\u00a0pm`;
};
